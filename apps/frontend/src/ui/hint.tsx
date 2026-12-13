"use client";

import { useEffect, useId, useState } from "react";
import { CircleHelp } from "lucide-react";

export function Hint({ label, children }: { label: string; children: string }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const [pinned, setPinned] = useState(false);
  function hide() {
    setPinned(false);
    setVisible(false);
  }
  useEffect(() => {
    if (!visible) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [visible]);
  return (
    <span
      className="hint"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => {
        if (!pinned) setVisible(false);
      }}
    >
      <button
        type="button"
        aria-label={label}
        aria-describedby={visible ? id : undefined}
        aria-expanded={visible}
        onFocus={() => setVisible(true)}
        onBlur={hide}
        onClick={() => {
          if (pinned) hide();
          else {
            setPinned(true);
            setVisible(true);
          }
        }}
      >
        <CircleHelp aria-hidden="true" size={17} />
      </button>
      {visible && (
        <span id={id} role="tooltip">
          {children}
        </span>
      )}
    </span>
  );
}
