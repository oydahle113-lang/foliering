/* FoliePlan Sketchfab importer widget. Add with <script src="./folieplan_sketchfab_importer.js" defer></script> to 3D HTML page. */
(() => {
  'use strict';
  if (document.getElementById('folieplan-sketchfab-importer')) return;
  const scriptUrl = 'https://apps.sketchfab.com/web-importer/sketchfab-importer.js';
  function mount() {
    const anchor = document.getElementById('libraryChoice') || document.getElementById('glbFile');
    if (!anchor) { console.warn('FoliePlan: Fant ikke 3D-bibliotek eller GLB-importfelt.'); return; }
    const host = anchor.closest('.card') || anchor.parentElement;
    const section = document.createElement('section');
    section.id = 'folieplan-sketchfab-importer';
    section.style.cssText = 'background:#1b324a;color:#f3f8fc;border:1px solid #4c6c86;border-radius:12px;padding:16px;margin:16px 0;max-width:100%';
    const title = document.createElement('h3'); title.textContent = 'Velg 3D-bil fra Sketchfab';
    const explanation = document.createElement('p');
    explanation.textContent = 'Søk, logg inn og velg en nedlastbar modell. Etter valg får du beskjed om neste steg for import til FoliePlan.';
    const widget = document.createElement('div'); widget.className = 'skfb-widget';
    const status = document.createElement('p'); status.setAttribute('role','status'); status.setAttribute('aria-live','polite');
    status.textContent = 'Laster Sketchfab-importer ...';
    const details = document.createElement('div');
    section.append(title, explanation, widget, status, details);
    host.insertAdjacentElement('afterend', section);
    const script = document.createElement('script'); script.src = scriptUrl; script.async = true;
    script.onload = () => {
      if (typeof window.SketchfabImporter !== 'function') { status.textContent = 'Sketchfab-importeren ble ikke tilgjengelig.'; return; }
      try {
        new window.SketchfabImporter(widget, {
          onModelSelected(result) {
            details.replaceChildren();
            status.textContent = 'Modell valgt. Automatisk overføring til FoliePlans GLB-lager er ennå ikke aktivert.';
            const note = document.createElement('p');
            note.textContent = 'Sketchfab har returnert nedlastingsinformasjon. For å bruke modellen i prosjektet må glTF-arkivet behandles og konverteres til GLB, eller du kan laste ned og importere en GLB manuelt.';
            details.append(note);
            // Only expose non-sensitive metadata. Never display temporary signed URLs or OAuth tokens.
            const name = result?.name || result?.model?.name;
            if (typeof name === 'string') {
              const label = document.createElement('p'); label.textContent = 'Valgt modell: ' + name; details.append(label);
            }
            window.dispatchEvent(new CustomEvent('folieplan:sketchfab-model-selected', { detail: { name: typeof name === 'string' ? name : null } }));
          }
        });
        status.textContent = 'Sketchfab-importeren er klar.';
      } catch (err) { status.textContent = 'Kunne ikke starte Sketchfab-importeren: ' + (err?.message || 'Ukjent feil'); }
    };
    script.onerror = () => { status.textContent = 'Kunne ikke laste Sketchfab-importeren. Kontroller internett og nettleserblokkering.'; };
    document.head.append(script);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, {once:true});
  else mount();
})();
