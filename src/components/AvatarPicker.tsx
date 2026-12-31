"use client";

import { memo, useCallback } from "react";
import { avatars, type AvatarItem } from "@/data/avatars";

interface AvatarButtonProps {
  avatar: AvatarItem;
  selected: boolean;
  onSelect: (key: number) => void;
}

const AvatarButton = memo(function AvatarButton({
  avatar,
  selected,
  onSelect,
}: AvatarButtonProps) {
  const handleClick = useCallback(() => {
    onSelect(avatar.key);
  }, [onSelect, avatar.key]);

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={avatar.label}
      aria-pressed={selected}
      className={`state-change aspect-square w-full p-1.5 rounded-xl border-2 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
        selected
          ? "avatar-selected-pop border-primary bg-primary/10 shadow-sm"
          : "border-outline bg-surface-elevated hover:border-primary/50"
      }`}
    >
      <img
        src={avatar.src}
        alt={avatar.label}
        className="w-10 h-10 object-contain pointer-events-none"
      />
    </button>
  );
});

interface AvatarPickerProps {
  selectedKey: number | null;
  onChange: (key: number) => void;
}

export const AvatarPicker = memo(function AvatarPicker({
  selectedKey,
  onChange,
}: AvatarPickerProps) {
  return (
    <div className="grid grid-cols-4 gap-2.5">
      {avatars.map((a) => (
        <AvatarButton
          key={a.key}
          avatar={a}
          selected={selectedKey === a.key}
          onSelect={onChange}
        />
      ))}
    </div>
  );
});
