import { NextResponse } from 'next/server';
import { buildWorkspaceFunctionFromPrompt } from '@/lib/fintable/server/agentEngine';
import type {
  OperatorRole,
  OsChatTurn,
  SignaturePolicyConfig,
  VisualCommandBookmark,
  WorkspaceFunction,
  WorkspaceFunctionSpec,
} from '@/lib/fintable/types';

export async function POST(req: Request) {
  try {
    const {
      prompt,
      operatorId,
      operatorName,
      operatorRole,
      knownSites,
      knownSuppliers,
      knownEmployees,
      existingFunctions,
      existingVisualBookmarks,
      signaturePolicy,
      preferredViewOverride,
      isClarificationAnswer,
      conversationHistory,
      activeFunction,
    } = (await req.json()) as {
      prompt?: string;
      operatorId?: string;
      operatorName?: string;
      operatorRole?: OperatorRole;
      knownSites?: string[];
      knownSuppliers?: string[];
      knownEmployees?: string[];
      existingFunctions?: WorkspaceFunction[];
      existingVisualBookmarks?: VisualCommandBookmark[];
      signaturePolicy?: SignaturePolicyConfig;
      preferredViewOverride?: WorkspaceFunctionSpec['preferredView'];
      isClarificationAnswer?: boolean;
      conversationHistory?: OsChatTurn[];
      activeFunction?: WorkspaceFunction | null;
    };
    if (!prompt || !prompt.trim()) {
      return NextResponse.json({ error: 'Wpisz polecenie do QDŁATY OS.' }, { status: 400 });
    }
    const routerResponse = await buildWorkspaceFunctionFromPrompt({
      prompt,
      operatorId,
      operatorName,
      operatorRole,
      knownSites: Array.isArray(knownSites) ? knownSites : [],
      knownSuppliers: Array.isArray(knownSuppliers) ? knownSuppliers : [],
      knownEmployees: Array.isArray(knownEmployees) ? knownEmployees : [],
      existingFunctions: Array.isArray(existingFunctions) ? existingFunctions : [],
      existingVisualBookmarks: Array.isArray(existingVisualBookmarks)
        ? existingVisualBookmarks
        : [],
      signaturePolicy,
      preferredViewOverride,
      isClarificationAnswer: isClarificationAnswer === true,
      conversationHistory: Array.isArray(conversationHistory) ? conversationHistory : [],
      activeFunction: activeFunction ?? null,
    });
    return NextResponse.json({
      ...routerResponse,
      fn: routerResponse.fn ?? routerResponse.closestAlternativeFn,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Błąd routera AI QDŁATY OS.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
