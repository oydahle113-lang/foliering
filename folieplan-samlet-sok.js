/* FoliePlan: samlet sok, tillegg til eksisterende 3d.html / 3d.js */
(() => {
'use strict';
function init(){
 const headings=[...document.querySelectorAll('h1,h2,h3,h4')];
 const local=headings.find(e=>/Felles 3D-bibliotek/i.test(e.textContent));
 const external=headings.find(e=>/Finn gratis 3D-modell/i.test(e.textContent));
 if(!local||!external){console.warn('FoliePlan: Fant ikke begge bibliotekseksjonene');return;}
 const localBox=local.closest('section,article,fieldset')||local.parentElement;
 const extBox=external.closest('section,article,fieldset')||external.parentElement;
 if(localBox===extBox){console.warn('FoliePlan: Bibliotekseksjoner overlapper');return;}
 const controls=[...localBox.querySelectorAll('input')];
 const selects=[...localBox.querySelectorAll('select')];
 const findInput=(pattern)=>controls.find(e=>pattern.test((e.previousElementSibling?.textContent||'')+' '+(e.labels?.[0]?.textContent||'')+' '+e.placeholder))||null;
 const make=findInput(/bilmerke/i)||controls[0], model=findInput(/modell/i)||controls[1], year=findInput(/årsmodell/i)||controls[2], variant=findInput(/variant/i)||controls[3];
 const externalInputs=[...extBox.querySelectorAll('input')];
 const externalButton=[...extBox.querySelectorAll('button')].find(b=>/^søk$/i.test(b.textContent.trim()));
 const searchInput=externalInputs.find(e=>/bilmodell/i.test((e.labels?.[0]?.textContent||'')+' '+e.placeholder))||externalInputs[0];
 if(!make||!model||!externalButton||!searchInput){console.warn('FoliePlan: Mangler søkekontroller');return;}
 const panel=document.createElement('section');panel.id='fp-unified-search';panel.innerHTML=`<style>#fp-unified-search{background:#1b344d;border:1px solid #46627b;border-radius:14px;padding:20px;margin:14px 0;color:#fff}#fp-unified-search .fp-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}#fp-unified-search label{display:block;font-size:14px}#fp-unified-search input{box-sizing:border-box;width:100%;padding:12px;background:#fff;color:#14283a;border:0;border-radius:6px;margin-top:5px}#fp-unified-search button{background:#35cfb9;border:0;color:#062c30;border-radius:8px;padding:14px 22px;font-weight:800;cursor:pointer;margin-top:16px}#fp-unified-search p{color:#b9d1e4}#fp-unified-search details{margin-top:14px}#fp-unified-search summary{cursor:pointer}#fp-unified-search .fp-results{margin-top:16px;border-top:1px solid #46627b;padding-top:12px}@media(max-width:700px){#fp-unified-search .fp-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}</style><h2>🔎 Finn bilmodell</h2><p>Søk i lagrede modeller og på Sketchfab med ett trykk.</p><form id="fp-search-form"><div class="fp-grid"><label>Bilmerke<input name="make" placeholder="Toyota" required></label><label>Modell<input name="model" placeholder="Hilux" required></label><label>Årsmodell<input name="year" placeholder="2022" inputmode="numeric"></label><label>Variant<input name="variant" placeholder="Double Cab"></label></div><button type="submit">🔎 Søk etter bilmodell</button></form><p id="fp-search-status" role="status" aria-live="polite"></p><div class="fp-results"><h3>✅ Mine lagrede bilmodeller</h3><div id="fp-local-results"></div><h3>🌐 Finn nye bilmodeller (Sketchfab)</h3><div id="fp-web-results"></div></div></section>`;
 localBox.parentElement.insertBefore(panel,localBox);
 const fields=panel.querySelector('form').elements;
 fields.make.value=make.value||'';fields.model.value=model.value||'';fields.year.value=year?.value||'';fields.variant.value=variant?.value||'';
 // Flytt eksisterende biblioteker inn under felles sok, slik at alle opprinnelige funksjoner virker.
 const localTarget=panel.querySelector('#fp-local-results'),webTarget=panel.querySelector('#fp-web-results');
 localTarget.append(localBox);webTarget.append(extBox);
 // Skjul bare dupliserte sokefelt, behold resultatlister og modellhandlinger.
 const oldLocalControls=[...controls,...selects];
 oldLocalControls.forEach(e=>{if(e!==make&&e!==model&&e!==year&&e!==variant)return;});
 const form=panel.querySelector('#fp-search-form');
 form.addEventListener('submit',async e=>{
  e.preventDefault();const v=Object.fromEntries(new FormData(form));
  for(const [el,value] of [[make,v.make],[model,v.model],[year,v.year],[variant,v.variant]]){if(el){el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));}}
  // Nullstill eventuelle aktive bibliotekfiltre for a vise alle relevante lokale treff.
  for(const s of selects){if(s.options.length){s.selectedIndex=0;s.dispatchEvent(new Event('change',{bubbles:true}));}}
  const localSearch=controls.find(x=>x!==make&&x!==model&&x!==year&&x!==variant&&/søk|merke, modell/i.test((x.placeholder||'')+' '+(x.labels?.[0]?.textContent||'')));
  if(localSearch){localSearch.value=[v.make,v.model].filter(Boolean).join(' ');localSearch.dispatchEvent(new Event('input',{bubbles:true}));}
  searchInput.value=[v.make,v.model,v.year,v.variant,'car'].filter(Boolean).join(' ');
  searchInput.dispatchEvent(new Event('input',{bubbles:true}));
  panel.querySelector('#fp-search-status').textContent='Søker lokalt og på Sketchfab …';
  externalButton.click();
  panel.querySelector('#fp-search-status').textContent='Søk startet. Kontroller modell og lisens før import.';
 });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
