// src/app/api/biuro/v2/agents/[agentId]/a2a/route.ts
//
// Serwer protokołu Google Agent-to-Agent (A2A) dla 4 biurowych pracowników V2:
// - biuro-pre-reconciler
// - biuro-data-scout
// - biuro-graph-inspector
// - biuro-web-verifier

import { NextRequest, NextResponse } from 'next/server';
import { TaskState } from '@a2a-js/sdk';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { buildA2ATaskResponse } from '@/lib/agents/a2aHelper';
import { BIURO_V2_A2A_AGENTS } from '@/lib/agents/registry';
import {
  runBiuroDataScoutWorker,
  runBiuroDocInvestigatorWorker,
  runBiuroGraphInspectorWorker,
  runBiuroPreReconcilerWorker,
  runBiuroWebVerifierWorker,
} from '@/lib/biuro/v2/biuro-a2a-workers';
import { loadVendorEmbeddingBridges } from '@/lib/biuro/v2/embedding-bridges.service';
import type { BiuroGraphNode } from '@/types/biuro/knowledgeGraph.types';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(
  _req: NextRequest,
  ctx: RouteContext<'/api/biuro/v2/agents/[agentId]/a2a'>
) {
  const { agentId } = await ctx.params;
  const card = BIURO_V2_A2A_AGENTS.find(a => a.id === agentId);
  if (!card) {
    return NextResponse.json({ error: `Nieznany agent A2A Biura: ${agentId}` }, { status: 404 });
  }
  return NextResponse.json(card);
}

export async function POST(
  req: NextRequest,
  ctx: RouteContext<'/api/biuro/v2/agents/[agentId]/a2a'>
) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  const { agentId } = await ctx.params;
  const taskId = `task_${agentId}_${Date.now()}`;

  try {
    const body = (await req.json()) as Record<string, any>;
    const session = (body.context?.session || body.payload || {}) as Record<string, any>;

    if (agentId === 'biuro-pre-reconciler') {
      const invoiceNodeId = String(session.invoiceNodeId || '');
      if (!invoiceNodeId) {
        return NextResponse.json(
          buildA2ATaskResponse({
            taskId,
            state: TaskState.TASK_STATE_INPUT_REQUIRED,
            messageText: 'Wymagany parametr invoiceNodeId.',
          }),
          { status: 400 }
        );
      }
      const invSnap = await adminDb.collection('biuro_graph_nodes').doc(invoiceNodeId).get();
      if (!invSnap.exists) {
        return NextResponse.json(
          buildA2ATaskResponse({
            taskId,
            state: TaskState.TASK_STATE_FAILED,
            messageText: `Nie znaleziono węzła faktury ${invoiceNodeId}.`,
          }),
          { status: 404 }
        );
      }
      const invNode = invSnap.data() as BiuroGraphNode;
      const nip = invNode.vendor_nip || '';
      const [scoutRes, bridges] = await Promise.all([
        runBiuroDataScoutWorker({ siteId: invNode.resolved_site_id, vendorNips: nip ? [nip] : [] }),
        loadVendorEmbeddingBridges(nip),
      ]);
      const report = runBiuroPreReconcilerWorker({
        invoiceNode: invNode,
        twoRingTargets: scoutRes.combinedNodes,
        bridges,
      });

      return NextResponse.json(
        buildA2ATaskResponse({
          taskId,
          state: TaskState.TASK_STATE_COMPLETED,
          messageText: `Warstwa 0 zł spięła ${report.matchedRatio} pozycji (luka: ${report.openGapNetPln.toFixed(2)} zł).`,
          data: report,
        })
      );
    }

    if (agentId === 'biuro-data-scout') {
      const scoutRes = await runBiuroDataScoutWorker({
        siteId: session.siteId || null,
        vendorNips: Array.isArray(session.vendorNips) ? session.vendorNips : [],
        categoryFilter: session.categoryFilter || null,
        textOrDimQuery: session.textOrDimQuery || null,
        queryEmbedding: Array.isArray(session.queryEmbedding) ? session.queryEmbedding : null,
      });

      return NextResponse.json(
        buildA2ATaskResponse({
          taskId,
          state: TaskState.TASK_STATE_COMPLETED,
          messageText: `Zwiadowca pobrał ${scoutRes.combinedNodes.length} otwartych węzłów (Budowa: ${scoutRes.siteRingNodes.length}, Kontrahent: ${scoutRes.vendorRingNodes.length}).`,
          data: scoutRes,
        })
      );
    }

    if (agentId === 'biuro-graph-inspector') {
      const invoiceNodeId = session.invoiceNodeId ? String(session.invoiceNodeId) : null;
      const invNode = invoiceNodeId
        ? ((await adminDb.collection('biuro_graph_nodes').doc(invoiceNodeId).get()).data() as BiuroGraphNode | undefined) || null
        : null;
      const vendorNip = session.vendorNip || invNode?.vendor_nip || null;
      const siteId = session.siteId || invNode?.resolved_site_id || null;
      const scoutRes = await runBiuroDataScoutWorker({
        siteId,
        vendorNips: vendorNip ? [String(vendorNip)] : [],
      });
      const findings = await runBiuroGraphInspectorWorker({
        invoiceNode: invNode,
        candidateNodes: scoutRes.combinedNodes,
      });

      return NextResponse.json(
        buildA2ATaskResponse({
          taskId,
          state: TaskState.TASK_STATE_COMPLETED,
          messageText: `Inspektor znalazł ${findings.openContracts.length} umów, ${findings.openReservations.length} rezerwacji i ${findings.outsideTableObservations.length} zapisów spoza tabeli.`,
          data: findings,
        })
      );
    }

    if (agentId === 'biuro-web-verifier') {
      const productName = String(session.productName || body.message?.parts?.[0]?.text || '').trim();
      if (!productName) {
        return NextResponse.json(
          buildA2ATaskResponse({
            taskId,
            state: TaskState.TASK_STATE_INPUT_REQUIRED,
            messageText: 'Podaj nazwę produktu do sprawdzenia w Google Search.',
          }),
          { status: 400 }
        );
      }
      const res = await runBiuroWebVerifierWorker({
        productName,
        row0Headers: Array.isArray(session.row0Headers) ? session.row0Headers : null,
        neighborItems: Array.isArray(session.neighborItems) ? session.neighborItems : [],
        expectedDimensions: session.expectedDimensions ? String(session.expectedDimensions) : null,
      });

      return NextResponse.json(
        buildA2ATaskResponse({
          taskId,
          state: TaskState.TASK_STATE_COMPLETED,
          messageText: res.proofSummaryPl,
          data: res,
        })
      );
    }

    if (agentId === 'biuro-doc-investigator') {
      const targetNodeId = String(session.targetNodeId || '').trim();
      const taskInstructionFromBrain = String(
        session.taskInstructionFromBrain || body.message?.parts?.[0]?.text || ''
      ).trim();
      if (!targetNodeId || !taskInstructionFromBrain) {
        return NextResponse.json(
          buildA2ATaskResponse({
            taskId,
            state: TaskState.TASK_STATE_INPUT_REQUIRED,
            messageText: 'Wymagane parametry targetNodeId oraz taskInstructionFromBrain.',
          }),
          { status: 400 }
        );
      }
      const res = await runBiuroDocInvestigatorWorker({
        targetNodeId,
        taskInstructionFromBrain,
      });
      return NextResponse.json(
        buildA2ATaskResponse({
          taskId,
          state: TaskState.TASK_STATE_COMPLETED,
          messageText: res.answerPl,
          data: res,
        })
      );
    }

    return NextResponse.json({ error: `Nieznany agent A2A Biura: ${agentId}` }, { status: 404 });
  } catch (err) {
    return NextResponse.json(
      buildA2ATaskResponse({
        taskId,
        state: TaskState.TASK_STATE_FAILED,
        messageText: err instanceof Error ? err.message : 'Błąd wykonania zadania A2A.',
      }),
      { status: 500 }
    );
  }
}
