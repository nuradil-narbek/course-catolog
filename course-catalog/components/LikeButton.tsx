"use client";

import { useState } from "react";

type LikeButtonProps = {
  initialLikes: number;
};

export function LikeButton({ initialLikes }: LikeButtonProps) {
  const [likes, setLikes] = useState<number>(initialLikes);

  return (
    <button onClick={() => setLikes(likes + 1)} className="rounded border px-3 py-1">
      ❤ {likes}
    </button>
  );
}
