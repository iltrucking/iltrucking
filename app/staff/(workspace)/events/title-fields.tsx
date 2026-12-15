"use client";
import { useState } from "react";

function eventSlug(title: string) {
  return title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 100)
    .replace(/^-|-$/g, "");
}

export function TitleFields({ title, slug }: { title?: string; slug?: string }) {
  const [custom, setCustom] = useState(!!slug);
  const [path, setPath] = useState(slug ?? "");
  return (
    <div className="workspace-grid event-editor-grid">
      <label>
        Title
        <input
          name="title"
          defaultValue={title}
          onChange={(e) => {
            if (!custom) setPath(eventSlug(e.target.value));
          }}
          maxLength={180}
          required
        />
      </label>
      <label>
        Event web address
        <input
          name="slug"
          value={path}
          onChange={(e) => {
            setCustom(true);
            setPath(e.target.value);
          }}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          maxLength={100}
          placeholder="boxing-night-2027"
          required
        />
        <span className="workspace-help">
          /events/{path || "your-event"} · Use lowercase letters, numbers and hyphens.
        </span>
      </label>
    </div>
  );
}
