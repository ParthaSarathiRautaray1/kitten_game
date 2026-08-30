"use client";

import { CardTile } from "@/components/card-tile";
import { Sheet } from "@/components/sheet";
import { rulesSections } from "./board-model";

export interface RulesSheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

const SECTIONS = rulesSections();

/** Every card in the deck and what it does, straight from the definitions. */
export function RulesSheet({ open, onClose }: RulesSheetProps) {
  return (
    <Sheet title="Card reference" open={open} onClose={onClose}>
      <div className="flex flex-col gap-6">
        {SECTIONS.map((section) => (
          <section key={section.category}>
            <h3 className="text-muted mb-1 text-xs font-semibold tracking-[0.3em] uppercase">
              {section.title}
            </h3>
            {section.note && <p className="text-muted mb-3 text-sm">{section.note}</p>}
            <ul className="flex flex-col gap-3">
              {section.entries.map((entry) => (
                <li key={entry.card.id} className="flex items-center gap-3">
                  <CardTile card={entry.card} size="sm" />
                  <div>
                    <p className="font-semibold">{entry.title}</p>
                    <p className="text-muted text-sm">{entry.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Sheet>
  );
}
