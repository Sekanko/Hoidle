import type { StaticImageData } from "next/image";

import bordersImage from "@/assets/images/modes/borders.png";
import classicImage from "@/assets/images/modes/classic.png";
import type { GameMode } from "@/shared/game-modes";

type GameModeMeta = {
  label: string;
  href: `/${GameMode}`;
  image: StaticImageData;
};

export const GAME_MODE_META: Record<GameMode, GameModeMeta> = {
  classic: { label: "Classic", href: "/classic", image: classicImage },
  borders: { label: "Borders", href: "/borders", image: bordersImage },
};
