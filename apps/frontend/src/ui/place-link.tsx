"use client";

import { useState, useRef } from "react";
import { MapPin } from "lucide-react";

export function PlaceLink({
  body,
  change,
}: {
  body: string;
  change: (value: string) => void;
}) {
  const [place, setPlace] = useState("");
  const disclosure = useRef<HTMLDetailsElement>(null);
  const name = place.trim();
  const encoded = encodeURIComponent(name)
    .replaceAll("(", "%28")
    .replaceAll(")", "%29");
  const label = name.replace(/[\\`*_{}[\]()<>!~|]/g, "\\$&");
  const line =
    "[" +
    label +
    "（Google マップ）](https://www.google.com/maps/search/?api=1&query=" +
    encoded +
    ")";
  const next = body + (body ? "\n\n" : "") + line;
  const tooLong = next.length > 20000;
  function add() {
    if (!name || tooLong) return;
    change(next);
    setPlace("");
    if (disclosure.current) disclosure.current.open = false;
    const field = document.getElementById("article-body");
    if (field instanceof HTMLTextAreaElement) {
      field.focus();
      requestAnimationFrame(() => {
        field.setSelectionRange(next.length, next.length);
        field.scrollTop = field.scrollHeight;
      });
    }
  }
  return (
    <details className="place-link" ref={disclosure}>
      <summary>
        <MapPin size={15} aria-hidden="true" />
        地図リンクを追加
      </summary>
      <p className="help" id="place-help">
        地名や緯度・経度が本文に載ります。公開できる場所だけを入力してください。現在地は取得しません。
      </p>
      <label>
        地名または緯度・経度
        <input
          value={place}
          maxLength={120}
          aria-describedby="place-help"
          onChange={(e) => setPlace(e.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              add();
            }
          }}
        />
      </label>
      {tooLong && name && (
        <p role="alert" className="failure">
          本文が上限を超えます。本文か地名を短くしてください。
        </p>
      )}
      <button type="button" disabled={!name || tooLong} onClick={add}>
        本文の末尾に追加
      </button>
    </details>
  );
}
