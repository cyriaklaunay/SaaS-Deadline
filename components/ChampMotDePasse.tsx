"use client";

import { useState } from "react";
import { Icon } from "./icons";

/** Champ mot de passe avec un œil pour afficher ou masquer ce qui est saisi. */
export default function ChampMotDePasse({
  value, onChange, className, autoComplete, minLength, required = true,
}: {
  value: string;
  onChange: (v: string) => void;
  className: string;
  autoComplete: string;
  minLength?: number;
  required?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="relative block">
      <input
        type={visible ? "text" : "password"}
        required={required}
        minLength={minLength}
        autoComplete={autoComplete}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${className} pr-12`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
        aria-pressed={visible}
        className="absolute inset-y-0 right-0 grid w-12 place-items-center text-muted hover:text-ink"
      >
        <Icon name={visible ? "eyeOff" : "eye"} size={20} />
      </button>
    </span>
  );
}
