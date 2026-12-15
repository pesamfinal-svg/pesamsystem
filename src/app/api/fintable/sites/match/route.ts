import { NextResponse } from 'next/server';
import { matchTextToSitesWithEmbeddings } from '@/lib/fintable/server/agentEngine';
import type { BoundingBox, ConstructionSite, CustomMetadataRule } from '@/lib/fintable/types';

export async function POST(req: Request) {
  try {
    const {
      rawText,
      sourceLabel,
      bbox,
      ruleKey,
      suggestedRule,
      constructionSites,
      aiLooksLikeSiteClue,
    } = (await req.json()) as {
      rawText?: string;
      sourceLabel?: string;
      bbox?: BoundingBox;
      ruleKey?: string;
      suggestedRule?: CustomMetadataRule;
      constructionSites?: ConstructionSite[];
      aiLooksLikeSiteClue?: boolean;
    };
    if (!rawText || !Array.isArray(constructionSites)) {
      return NextResponse.json(
        { error: 'Wymagane pola: rawText oraz constructionSites.' },
        { status: 400 }
      );
    }
    const match = await matchTextToSitesWithEmbeddings({
      rawText,
      sourceLabel: sourceLabel || 'Komentarz',
      bbox,
      ruleKey,
      suggestedRule,
      sites: constructionSites,
      aiLooksLikeSiteClue: Boolean(aiLooksLikeSiteClue),
    });
    return NextResponse.json({ match });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Błąd dopasowania budowy przez embeddingi.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
