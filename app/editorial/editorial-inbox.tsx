"use client";
import { useState } from "react";
import { applyIndividualDecisionResult } from "@/lib/editorial-dashboard/individual-card-state";
import type { EditorialDraftFormat } from "@/lib/editorial-dashboard/ai-drafts";
import { approveOne, approveSelected, generateDraft, rejectOne, rejectSelected, saveDraft } from "./actions";

export type EditorialInboxArticle = { id: string; slug: string; title: string; excerpt: string; image_url: string; source_name: string; source_url: string; published_at: string; editorial_format?: EditorialDraftFormat | null; latamworldnews_summary?: string | null; editorial_key_takeaway?: string | null; editorial_what_to_watch?: string | null; editorial_latam_impact?: string | null; editorial_generated_at?: string | null; editorial_model?: string | null; editorial_input_hash?: string | null; suggested: { category: string; region: string; country: string | null; topic_slug: string; evidence_terms: string[] } };
type Draft = { editorial_format: EditorialDraftFormat; latamworldnews_summary: string; editorial_key_takeaway: string; editorial_what_to_watch: string; editorial_latam_impact: string; editorial_generated_at?: string; editorial_model?: string; editorial_input_hash?: string };
const formats: Array<{ value: EditorialDraftFormat; label: string }> = [{ value: "brief", label: "Noticia breve" }, { value: "context", label: "Contexto y seguimiento" }, { value: "latam_impact", label: "Impacto LATAM" }];
function initialDraft(article: EditorialInboxArticle): Draft { return { editorial_format: article.editorial_format || "brief", latamworldnews_summary: article.latamworldnews_summary ?? "", editorial_key_takeaway: article.editorial_key_takeaway ?? "", editorial_what_to_watch: article.editorial_what_to_watch ?? "", editorial_latam_impact: article.editorial_latam_impact ?? "", editorial_generated_at: article.editorial_generated_at ?? "", editorial_model: article.editorial_model ?? "", editorial_input_hash: article.editorial_input_hash ?? "" }; }

export function EditorialInbox({ initialArticles }: { initialArticles: EditorialInboxArticle[] }) {
  const [articles, setArticles] = useState(initialArticles); const [drafts, setDrafts] = useState<Record<string, Draft>>(() => Object.fromEntries(initialArticles.map((article) => [article.slug, initialDraft(article)]))); const [message, setMessage] = useState<string | null>(null); const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState("");
  const [busy, setBusy] = useState("");
  const locked = !!busy;
  const update = (slug: string, patch: Partial<Draft>) => setDrafts((current) => ({ ...current, [slug]: { ...current[slug], ...patch } }));
  async function run(slug: string, label: string, task: () => Promise<void>) {
    if (locked) return;
    setActive(slug);
    setBusy(label);
    setMessage(null);
    setError(null);
    try { await task(); }
    catch { setError("No se pudo completar la operación. Comprueba tu conexión y la sesión editorial."); }
    finally { setBusy(""); }
  }

  async function persist(slug: string) {
    const result = await saveDraft(slug, drafts[slug]);
    if (!result.ok || !result.draft) {
      setError(result.error ?? "No se pudo guardar el borrador.");
      return false;
    }
    update(slug, result.draft);
    return true;
  }

  function decide(slug: string, decision: "approved" | "rejected") {
    return run(slug, decision === "approved" ? "Aprobando…" : "Rechazando…", async () => {
      if (decision === "approved" && !(await persist(slug))) return;
      const result = decision === "approved" ? await approveOne(slug) : await rejectOne(slug);
      if (!result.ok) { setError(applyIndividualDecisionResult(articles, result).error); return; }
      setArticles(current => applyIndividualDecisionResult(current, result).articles);
      setActive("");
      setMessage(decision === "approved" ? "Artículo aprobado y publicado." : "Artículo rechazado y eliminado definitivamente.");
    });
  }

  function generate(slug: string) {
    return run(slug, "Generando…", async () => {
      const result = await generateDraft(slug, drafts[slug].editorial_format);
      if (!result.ok || !result.draft) {
        setError(result.error ?? "No se pudo generar el borrador.");
        return;
      }
      update(slug, result.draft);
      setMessage("Borrador generado. Revísalo antes de aprobar. Al aprobar se guardarán tus cambios.");
    });
  }

  function save(slug: string) {
    return run(slug, "Guardando…", async () => {
      if (await persist(slug)) setMessage("Borrador guardado. La noticia continúa pendiente.");
    });
  }

  return <form className="mt-6 space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-slate-600" aria-live="polite">{articles.length} noticias pendientes. La generación nunca publica automáticamente.</p><div className="flex gap-3"><button disabled={locked} formAction={approveSelected} className="rounded bg-emerald-700 px-4 py-2 font-medium text-white">Aprobar seleccionadas</button><button disabled={locked} formAction={rejectSelected} className="rounded bg-red-700 px-4 py-2 font-medium text-white">Rechazar seleccionadas</button></div></div>{!active && message ? <p role="status" className="rounded border border-emerald-200 bg-emerald-50 p-3 text-emerald-800">{message}</p> : null}{articles.map((article) => { const draft = drafts[article.slug] ?? initialDraft(article); return <article key={article.slug} className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm"><div className="flex gap-3"><input type="checkbox" name="slug" value={article.slug} aria-label={`Seleccionar ${article.title}`} className="mt-1 h-5 w-5" /><div className="min-w-0 flex-1"><h2 className="text-lg font-semibold"><a href={article.source_url} target="_blank" rel="noopener noreferrer" className="underline decoration-brand-accent underline-offset-4 hover:text-brand">{article.title}</a></h2><p className="mt-1 text-sm text-slate-600">{article.source_name || "Fuente original"} · {article.published_at}</p><p className="mt-3 text-sm text-slate-700">{article.excerpt || "Sin extracto disponible."}</p><div className="mt-4 grid gap-3 rounded border border-slate-200 bg-slate-50 p-4"><label className="text-sm font-medium">Formato<select value={draft.editorial_format} onChange={(event) => update(article.slug, { editorial_format: event.target.value as EditorialDraftFormat })} disabled={locked} className="mt-1 block w-full rounded border p-2">{formats.map((format) => <option key={format.value} value={format.value}>{format.label}</option>)}</select></label><button type="button" onClick={() => generate(article.slug)} disabled={locked} className="w-fit rounded bg-brand px-3 py-2 text-sm text-white disabled:opacity-60">{active === article.slug && busy === "Generando…" ? "Generando…" : "Generar borrador editorial"}</button>{active === article.slug && (error ? <p role="alert" className="text-sm text-red-800">{error}</p> : <p role="status" className="text-sm text-emerald-800">{busy || message}</p>)}<label className="text-sm font-medium">Qué pasó<textarea disabled={locked && active === article.slug} value={draft.latamworldnews_summary} onChange={(event) => update(article.slug, { latamworldnews_summary: event.target.value })} className="mt-1 block w-full rounded border p-2" rows={4} /></label><label className="text-sm font-medium">La clave<input disabled={locked && active === article.slug} value={draft.editorial_key_takeaway} onChange={(event) => update(article.slug, { editorial_key_takeaway: event.target.value })} className="mt-1 block w-full rounded border p-2" /></label>{draft.editorial_format !== "brief" ? <label className="text-sm font-medium">Qué mirar ahora<textarea disabled={locked && active === article.slug} value={draft.editorial_what_to_watch} onChange={(event) => update(article.slug, { editorial_what_to_watch: event.target.value })} className="mt-1 block w-full rounded border p-2" rows={2} /></label> : null}{draft.editorial_format === "latam_impact" ? <label className="text-sm font-medium">Impacto para América Latina<textarea disabled={locked && active === article.slug} value={draft.editorial_latam_impact} onChange={(event) => update(article.slug, { editorial_latam_impact: event.target.value })} className="mt-1 block w-full rounded border p-2" rows={2} /></label> : null}<button type="button" onClick={() => save(article.slug)} disabled={locked} className="w-fit rounded border border-brand px-3 py-2 text-sm font-medium text-brand disabled:opacity-60">Guardar borrador</button></div><div className="mt-4 flex gap-2"><button type="button" onClick={() => decide(article.slug, "approved")} disabled={locked} className="rounded bg-emerald-700 px-3 py-2 text-sm text-white disabled:opacity-60">Aprobar</button><button type="button" onClick={() => decide(article.slug, "rejected")} disabled={locked} className="rounded bg-red-700 px-3 py-2 text-sm text-white disabled:opacity-60">Rechazar</button></div></div></div></article>; })}</form>;
}
