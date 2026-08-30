"use client";

import { type ReactNode, useState } from "react";
import { Button } from "@/components/button";
import { CardTile } from "@/components/card-tile";
import { Countdown } from "@/components/countdown";
import { cardFace, findCard } from "@/game/cards";
import { type Card, type CardId, type PlayerView } from "@/game/types";
import { type ActionInput } from "@/hooks/use-game-action";
import {
  type PlaySelection,
  placementLabel,
  playerName,
  speciesName,
  targetablePlayers,
  waitingText,
} from "./board-model";

export interface PromptPanelProps {
  readonly view: PlayerView;
  /** Meaning of the selected cards while it is the viewer's turn. */
  readonly selection: PlaySelection;
  readonly selectedIds: readonly CardId[];
  readonly pending: boolean;
  /** Narration of the play under reaction, for the Nullify window. */
  readonly lastPlay: string | null;
  /** The viewer's still-valid Scout peek, if any. */
  readonly scoutedTop: readonly Card[] | null;
  readonly submit: (input: ActionInput) => Promise<PlayerView | null>;
  readonly clearSelection: () => void;
}

/**
 * The action zone. Renders exactly what `view.prompt` asks of the viewer and
 * nothing else, so the UI can never offer a move the engine would reject
 * for being out of turn.
 */
export function PromptPanel(props: PromptPanelProps) {
  const { view, pending, submit } = props;
  const prompt = view.prompt;

  switch (prompt.kind) {
    case "YOUR_TURN":
      return (
        <Panel
          title="Your turn"
          subtitle={
            prompt.turnsRemaining > 1 ? `${prompt.turnsRemaining} turns to take` : undefined
          }
          deadlineAt={view.turnDeadlineAt}
        >
          <TurnActions {...props} />
        </Panel>
      );

    case "MAY_NULLIFY": {
      const nullify = view.hand.find((card) => card.kind === "NULLIFY");
      const played = view.discardTop
        ? `${cardFace(view.discardTop).title} was played`
        : "A card was played";
      return (
        <Panel title="Nullify window" deadlineAt={prompt.deadlineAt}>
          <p className="text-sm">{props.lastPlay ?? played}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {nullify && (
              <Button
                onClick={() => void submit({ type: "PLAY_NULLIFY", cardId: nullify.id })}
                disabled={pending}
              >
                Play Nullify
              </Button>
            )}
            <Button
              variant="secondary"
              onClick={() => void submit({ type: "PASS_REACTION" })}
              disabled={pending}
            >
              {nullify ? "Let it happen" : "Pass"}
            </Button>
          </div>
        </Panel>
      );
    }

    case "CHOOSE_CARD_TO_GIVE": {
      const chosenId = props.selectedIds[0];
      const chosen = chosenId ? findCard(view.hand, chosenId) : undefined;
      return (
        <Panel
          title={`${playerName(view, prompt.toPlayerId)} wants a card`}
          subtitle="Choose which card to hand over."
          deadlineAt={prompt.deadlineAt}
        >
          {chosen ? (
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                onClick={() => void submit({ type: "GIVE_CARD", cardId: chosen.id })}
                disabled={pending}
              >
                Give {cardFace(chosen).title}
              </Button>
              <Button variant="ghost" onClick={props.clearSelection} disabled={pending}>
                Cancel
              </Button>
            </div>
          ) : (
            <p className="text-muted text-sm">Tap a card in your hand.</p>
          )}
        </Panel>
      );
    }

    case "PLACE_BLAST":
      return (
        <Panel
          title="You survived the Blast!"
          subtitle="Slip it back into the deck — nobody will see where."
          deadlineAt={prompt.deadlineAt}
        >
          <BlastPlacement
            key={view.version}
            deckSize={prompt.deckSize}
            pending={pending}
            onPlace={(position) => void submit({ type: "PLACE_BLAST", position })}
          />
        </Panel>
      );

    case "NONE":
      return (
        <Panel title={waitingText(view)}>
          {props.scoutedTop && <ScoutPeek cards={props.scoutedTop} />}
        </Panel>
      );
  }
}

/* ------------------------------------------------------------------------ */

function Panel({
  title,
  subtitle,
  deadlineAt = null,
  children,
}: {
  readonly title: string;
  readonly subtitle?: string | undefined;
  readonly deadlineAt?: number | null;
  readonly children?: ReactNode;
}) {
  return (
    <section
      aria-live="polite"
      className="bg-surface border-muted/30 flex w-full flex-col items-center gap-3 rounded-2xl border p-4 text-center"
    >
      <header className="flex flex-col items-center gap-1">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-bold">{title}</h2>
          <Countdown deadlineAt={deadlineAt} />
        </div>
        {subtitle && <p className="text-muted text-sm">{subtitle}</p>}
      </header>
      {children}
    </section>
  );
}

function ScoutPeek({ cards }: { readonly cards: readonly Card[] }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <p className="text-muted text-xs font-semibold tracking-wider uppercase">Top of the deck</p>
      <ul className="flex gap-2" aria-label="Scouted cards">
        {cards.map((card) => (
          <li key={card.id}>
            <CardTile card={card} size="sm" />
          </li>
        ))}
      </ul>
    </div>
  );
}

function TurnActions(props: PromptPanelProps) {
  const { view, selection, pending, submit, clearSelection, scoutedTop } = props;
  const targets = targetablePlayers(view);

  const draw = (
    <Button
      variant={selection.kind === "NONE" ? "primary" : "secondary"}
      onClick={() => void submit({ type: "DRAW_CARD" })}
      disabled={pending}
    >
      {pending ? "Working…" : "Draw a card"}
    </Button>
  );
  const cancel = (
    <Button variant="ghost" onClick={clearSelection} disabled={pending}>
      Cancel
    </Button>
  );

  switch (selection.kind) {
    case "NONE":
      return (
        <>
          {scoutedTop && <ScoutPeek cards={scoutedTop} />}
          <p className="text-muted text-sm">
            Play cards from your hand, then draw to end your turn.
          </p>
          {draw}
        </>
      );

    case "CREATURE_ALONE":
      return (
        <>
          <p className="text-sm">
            {selection.partners.length > 0
              ? `Tap another ${speciesName(selection.card)} to play the pair.`
              : `You need two ${speciesName(selection.card)}s to play a pair.`}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {cancel}
            {draw}
          </div>
        </>
      );

    case "CARD":
      if (!selection.needsTarget) {
        return (
          <>
            <p className="text-muted text-sm">{cardFace(selection.card).text}</p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                onClick={() => void submit({ type: "PLAY_CARD", cardId: selection.card.id })}
                disabled={pending}
              >
                Play {cardFace(selection.card).title}
              </Button>
              {cancel}
            </div>
          </>
        );
      }
      return (
        <TargetPicker
          label={`${cardFace(selection.card).title}: ask for a card from…`}
          targets={targets}
          pending={pending}
          onPick={(targetPlayerId) =>
            void submit({ type: "PLAY_CARD", cardId: selection.card.id, targetPlayerId })
          }
          cancel={cancel}
        />
      );

    case "PAIR":
      return (
        <TargetPicker
          label={`${speciesName(selection.cards[0])} pair: steal a random card from…`}
          targets={targets}
          pending={pending}
          onPick={(targetPlayerId) =>
            void submit({
              type: "PLAY_PAIR",
              cardIds: [selection.cards[0].id, selection.cards[1].id],
              targetPlayerId,
            })
          }
          cancel={cancel}
        />
      );
  }
}

function TargetPicker({
  label,
  targets,
  pending,
  onPick,
  cancel,
}: {
  readonly label: string;
  readonly targets: PlayerView["players"];
  readonly pending: boolean;
  readonly onPick: (playerId: string) => void;
  readonly cancel: ReactNode;
}) {
  return (
    <>
      <p className="text-sm">{label}</p>
      <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Target player">
        {targets.map((target) => (
          <Button
            key={target.id}
            variant="secondary"
            onClick={() => onPick(target.id)}
            disabled={pending}
          >
            {target.name}
            <span className="text-muted ml-2 text-xs">{target.handSize}</span>
          </Button>
        ))}
        {cancel}
      </div>
    </>
  );
}

function BlastPlacement({
  deckSize,
  pending,
  onPlace,
}: {
  readonly deckSize: number;
  readonly pending: boolean;
  readonly onPlace: (position: number) => void;
}) {
  const [position, setPosition] = useState(0);
  return (
    <div className="flex w-full max-w-xs flex-col items-center gap-3">
      <label className="flex w-full flex-col gap-2">
        <span className="text-sm font-semibold">{placementLabel(position, deckSize)}</span>
        <input
          type="range"
          min={0}
          max={deckSize}
          step={1}
          value={position}
          onChange={(event) => setPosition(Number(event.target.value))}
          className="accent-accent w-full"
          aria-valuetext={placementLabel(position, deckSize)}
        />
      </label>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="ghost" onClick={() => setPosition(0)} disabled={pending}>
          Top
        </Button>
        <Button variant="ghost" onClick={() => setPosition(deckSize)} disabled={pending}>
          Bottom
        </Button>
      </div>
      <Button onClick={() => onPlace(position)} disabled={pending}>
        {pending ? "Placing…" : "Place the Blast"}
      </Button>
    </div>
  );
}
