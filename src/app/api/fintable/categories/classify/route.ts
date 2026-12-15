import { NextResponse } from 'next/server';
import { classifyLineItemsThreeLayer } from '@/lib/fintable/server/agentEngine';
import type { ProductCategoryMemoryEntry } from '@/lib/fintable/types';

export async function POST(req: Request) {
  try {
    const { items, supplierNip, productCategoryMemory } = (await req.json()) as {
      items?: { id: string; productName: string; code?: string; unit?: string }[];
      supplierNip?: string;
      productCategoryMemory?: ProductCategoryMemoryEntry[];
    };
    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: 'Wymagana niepusta tablica items do klasyfikacji.' },
        { status: 400 }
      );
    }
    const assignments = await classifyLineItemsThreeLayer({
      items: items.slice(0, 120),
      supplierNip,
      memory: Array.isArray(productCategoryMemory) ? productCategoryMemory : [],
    });
    return NextResponse.json({ assignments });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Błąd klasyfikacji pozycji do drzewa 16+2.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
