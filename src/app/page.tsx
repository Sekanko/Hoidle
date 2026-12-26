import { Suspense } from "react";

import { CurrentModeList, ModeList } from "./_components/mode-list";

export default function HomePage() {
  return (
    <nav aria-label="Game modes">
      <Suspense fallback={<ModeList disabledModes={[]} />}>
        <CurrentModeList />
      </Suspense>
    </nav>
  );
}
