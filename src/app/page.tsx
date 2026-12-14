import { ModeCard } from "@/features/game/components/mode-card";
import { GAME_MODES } from "@/shared/game-modes";

export default function HomePage() {
  return (
    <nav aria-label="Game modes">
      <ul className="flex flex-wrap justify-center gap-x-[10vw] gap-y-8 pt-2 md:gap-x-68">
        {GAME_MODES.map((mode) => (
          <li key={mode} className="w-[min(40vw,170px)]">
            <ModeCard mode={mode} />
          </li>
        ))}
      </ul>
    </nav>
  );
}
