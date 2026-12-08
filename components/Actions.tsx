"use client";
import { useTransition } from "react";
import { renouveler, supprimer } from "@/app/(app)/actions";

export default function Actions({ id, montant }: { id: string; montant: number | null }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex gap-2 text-xs">
      <button disabled={pending} className="rounded border px-2 py-1 hover:bg-slate-50"
        onClick={() => {
          const saisie = prompt("Nouveau montant (laisser vide = inchangé)", montant?.toString() ?? "");
          if (saisie === null) return;
          start(() => renouveler(id, saisie.trim() === "" ? null : Number(saisie.replace(",", "."))));
        }}>
        Renouvelé
      </button>
      <button disabled={pending} className="rounded border px-2 py-1 text-red-600 hover:bg-red-50"
        onClick={() => confirm("Supprimer cette échéance ?") && start(() => supprimer(id))}>
        Suppr.
      </button>
    </div>
  );
}
