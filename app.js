(() => {
  "use strict";
  const URL = "https://nemdeodlshebvzwfsafx.supabase.co",
    KEY = "sb_publishable_K2Pc891HzHOQQUu70ras-A_VMMq8oxD";
  const $ = (id) => document.getElementById(id),
    norm = (s) => (s || "").trim().toLocaleLowerCase("nb-NO"),
    kr = (n) =>
      n.toLocaleString("nb-NO", { style: "currency", currency: "NOK" }),
    valid = (n) => Number.isFinite(n) && n > 0 && n <= 9999;
  let db,
    user,
    family,
    members = [],
    shopping = [],
    pantry = [],
    offers = [],
    locations = [],
    busy = false;
  let selectedProduct = null;
  let shoppingPhotoFile = null;
  const btn = (text, fn) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.addEventListener("click", fn);
    return b;
  };
  function msg(text) {
    $("status").textContent = text;
  }
  function err(e) {
    msg("⚠️ " + (e?.message || String(e)));
  }
  async function run(fn) {
    if (busy) return;
    busy = true;
    try {
      await fn();
    } catch (e) {
      err(e);
    } finally {
      busy = false;
    }
  }
  function check(result) {
    if (result.error) throw result.error;
    return result.data;
  }
  function setVisible(logged) {
    $("login").hidden = logged;
    $("app").hidden = !logged;
  }
  async function init() {
    if (!window.supabase) {
      msg(
        "Kunne ikke laste Supabase-biblioteket. Kontroller internettforbindelsen.",
      );
      return;
    }
    db = window.supabase.createClient(URL, KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
    const { data, error } = await db.auth.getUser();
    if (error && error.name !== "AuthSessionMissingError")
      console.warn(error.message);
    if (data?.user) await enter(data.user);
    else {
      msg("Logg inn for å åpne familiens felles liste.");
      setVisible(false);
    }
    db.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        user = null;
        family = null;
        setVisible(false);
        msg("Logg inn for å åpne listen.");
      }
    });
  }
  async function enter(u) {
    user = u;
    msg("Henter familiens data ...");
    const m = check(
      await db
        .from("family_members")
        .select("family_id,display_name,role")
        .eq("user_id", u.id)
        .limit(1),
    );
    if (!m.length) {
      setVisible(false);
      msg("Kontoen er opprettet, men er ikke lagt til i Familien Dahle ennå.");
      return;
    }
    const f = check(
      await db
        .from("families")
        .select("id,name")
        .eq("id", m[0].family_id)
        .single(),
    );
    family = f;
    const all = check(
      await db
        .from("family_members")
        .select("user_id,display_name")
        .eq("family_id", f.id),
    );
    members = all;
    $("who").textContent = "👤 " + m[0].display_name;
    $("familyLabel").textContent = f.name;
    setVisible(true);
      await refresh();
      await loadOfferWatch();
      await loadFamilyTheme();
      msg(
        "✅ Tilkoblet " +
        f.name +
        " · Endringer oppdateres automatisk hvert 15. sekund.",
    );
  }
    // v40.2.19: family-shared appearance. No shopping or pantry data changes.
    let familyTheme=null;
    function easterSunday(year){
      const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4;
      const f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30;
      const i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k+700)%7;
      const m=Math.floor((a+11*h+22*l)/451),n=h+l-7*m+114;
      return new Date(year,Math.floor(n/31)-1,n%31+1);
    }
    function seasonTheme(){
      const now=new Date(),month=now.getMonth()+1,day=now.getDate();
      const easter=easterSunday(now.getFullYear());
      if(Math.abs((new Date(now.getFullYear(),now.getMonth(),day)-easter)/86400000)<=12)return 'easter';
      if(month===12)return 'christmas';
      if(month>=6&&month<=8)return 'summer';
      if(month>=9&&month<=11)return 'autumn';
      if(month<=2)return 'winter';
      return 'easter';
    }
    async function applyFamilyTheme(){
      const choice=familyTheme?.theme_mode||'standard';
      const theme=choice==='auto'?seasonTheme():choice;
      document.body.dataset.theme=theme;
      const header=$('familyHeader');
      const colors={standard:'#087b52',christmas:'#8e3035',easter:'#b17c17',summer:'#087e78',autumn:'#975b25',winter:'#416b9b',custom:'#087b52'};
      header.style.backgroundColor=colors[theme]||colors.standard;
      document.querySelectorAll('.primary,.tabs .active').forEach(el=>{el.style.backgroundColor=colors[theme]||colors.standard;el.style.borderColor=colors[theme]||colors.standard;});
      let image=theme==='custom'?null:({christmas:'theme-christmas.png',easter:'theme-easter.png',summer:'theme-summer.png',autumn:'theme-autumn.png',winter:'theme-winter.png'})[theme];
      if(theme==='custom'&&familyTheme?.image_path){try{image=await imageFor({image_path:familyTheme.image_path});}catch(e){console.warn('Toppbilde utilgjengelig',e);}}
      header.style.backgroundImage=image?'url('+JSON.stringify(image)+')':'none';
      const old=$('themeWelcome');if(old)old.remove();
      const text=(familyTheme?.greeting||'').trim();
      if(text){const label=document.createElement('div');label.id='themeWelcome';label.textContent=text;header.append(label);}
    }
    async function loadFamilyTheme(){
      const res=await db.from('family_theme_settings').select('*').eq('family_id',family.id).maybeSingle();
      if(res.error){console.warn('Temainnstillinger krever SQL for v40.2.19',res.error);$('themeFeedback').textContent='Kjør SQL-filen for v40.2.19 før du lagrer tema.';return;}
      familyTheme=res.data||{theme_mode:'standard',greeting:'',image_path:null};
      $('themeMode').value=familyTheme.theme_mode||'standard';
      $('themeGreeting').value=familyTheme.greeting||'';
      await applyFamilyTheme();
    }
    $('themeSave').addEventListener('click',()=>run(async()=>{
      if(!family)return;
      const mode=$('themeMode').value, file=$('themePhoto').files?.[0];
      let path=null;
      if(file)path=await uploadPhoto(file);
      const data={family_id:family.id,theme_mode:mode,greeting:$('themeGreeting').value.trim(),image_path:path||familyTheme?.image_path||null,updated_at:new Date().toISOString()};
      try{check(await db.from('family_theme_settings').upsert(data,{onConflict:'family_id'}));}
      catch(e){if(path)await db.storage.from('family-images').remove([path]);throw e;}
      familyTheme=data;$('themePhoto').value='';await applyFamilyTheme();
      $('themeFeedback').textContent='✅ Utseendet er lagret for familien.';
    }));
    $('themeReset').addEventListener('click',()=>run(async()=>{
      if(!family||!confirm('Tilbakestille familiens tema til standard?'))return;
      const data={family_id:family.id,theme_mode:'standard',greeting:'',image_path:null,updated_at:new Date().toISOString()};
      check(await db.from('family_theme_settings').upsert(data,{onConflict:'family_id'}));
      familyTheme=data;$('themeMode').value='standard';$('themeGreeting').value='';await applyFamilyTheme();
      $('themeFeedback').textContent='✅ Standardutseendet er tilbake. Tidligere opplastede bilder slettes ikke.';
    }));
    // v40.2.20: family-shared offer watch; price observations are not verified flyer offers.
    let watchedProducts=[];
    function watchKey(x){return validGtin(x.gtin)||'name:'+norm(x.name);}
    function watched(x){return watchedProducts.find(w=>w.watch_key===watchKey(x))||null;}
    async function loadOfferWatch(){
      if(!family)return;
      const r=await db.from('family_offer_watch').select('*').eq('family_id',family.id).order('product_name');
      if(r.error){$('watchStatus').textContent='⚠️ Tilbudsvakt krever SQL-oppdateringen for 40.2.20: '+r.error.message;return;}
      watchedProducts=r.data||[];renderOfferWatch();render();
    }
    async function toggleOfferWatch(x){
      const prior=watched(x);
      if(prior){if(!confirm('Slutte å følge tilbud på «'+x.name+'»?'))return;
        check(await db.from('family_offer_watch').delete().eq('id',prior.id).eq('family_id',family.id));
      }else{
        // One tap to follow. Optional threshold can be set later in the watch list.
        const limit=null;
        const known=registeredProduct(x);
        const identity={...x,gtin:validGtin(x.gtin)||validGtin(known?.gtin),package_size:x.package_size||known?.package_size};
        const row={family_id:family.id,watch_key:watchKey(identity),product_name:identity.name,
          gtin:validGtin(identity.gtin)||null,package_size:identity.package_size||null,
          image_path:x.image_path||null,image_url:x.image_url||known?.image_url||null,
          target_price:limit,updated_at:new Date().toISOString()};
        check(await db.from('family_offer_watch').upsert(row,{onConflict:'family_id,watch_key'}));
      }
      await loadOfferWatch();msg('✅ Tilbudsvakten er oppdatert.');
    }
    function renderOfferWatch(){
      const box=$('watchList');if(!box)return;box.replaceChildren();
      $('watchCount').textContent=watchedProducts.length+' produkter følges';
      for(const x of watchedProducts){
        const row=document.createElement('div');row.className='row';
        const name=document.createElement('strong');name.textContent=x.product_name;
        const detail=document.createElement('p');detail.className='muted';detail.textContent='GTIN: '+(x.gtin||'mangler')+' · Pakning: '+packageLabel(x)+' · '+(x.target_price==null?'Følger alle sammenlignbare priser':'Valgfri prisgrense: '+kr(Number(x.target_price)));
        row.append(name,detail,btn('✏️ Prisgrense',()=>run(async()=>{
          const raw=prompt('Ny ønsket maksimalpris per pakke (tomt = alle priser)',x.target_price==null?'':String(x.target_price));
          if(raw===null)return;const n=raw.trim()?Number(raw.replace(',','.')):null;
          if(n!==null&&(!Number.isFinite(n)||n<=0||n>100000))throw Error('Ugyldig prisgrense');
          check(await db.from('family_offer_watch').update({target_price:n}).eq('id',x.id).eq('family_id',family.id));await loadOfferWatch();
        })),btn('🔕 Slutt å følge',()=>run(()=>toggleOfferWatch({name:x.product_name,gtin:x.gtin}))));
        if(x.image_path||x.image_url)imageFor(x).then(url=>{if(url)row.prepend(imageNode(url,x.product_name));}).catch(console.warn);
        box.append(row);
      }
      if(!watchedProducts.length)box.textContent='Ingen varer følges ennå. Trykk 🔔 Følg tilbud på en vare i handlelisten eller lageret.';
    }
    async function checkWatchedPrices(){
      const box=$('watchResults');box.replaceChildren();box.hidden=false;
      if(!watchedProducts.length){box.textContent='Merk noen produkter først.';return;}
      const status=document.createElement('p');box.append(status);
      for(let i=0;i<watchedProducts.length;i++){
        const x=watchedProducts[i];status.textContent='Søker '+(i+1)+' av '+watchedProducts.length+' ...';
        const row=document.createElement('div');row.className='row';box.append(row);
        const title=document.createElement('strong');title.textContent=x.product_name;row.append(title);
        const info=document.createElement('div');info.className='muted';row.append(info);
        try{
          const found=await fetchPriceSuggestions(x.product_name);
          const exact=found.filter(o=>compatiblePrice(x,o));
          const observations=exact.flatMap(o=>o.prices.map(v=>({...v,product:o})))
            .filter(v=>v.store&&v.store!=='Butikk ikke oppgitt'&&Number.isFinite(v.price)&&v.price>=0);
          const stores=new Map();
          for(const observation of observations){
            const prev=stores.get(observation.store);
            if(!prev||observation.price<prev.price)stores.set(observation.store,observation);
          }
          const prices=[...stores.values()].sort((a,b)=>a.price-b.price);
          const best=prices[0];
          if(!validGtin(x.gtin)){info.textContent='⚠️ GTIN mangler. Identifiser varen med Finn pris først. Ingen sikker sammenligning.';continue;}
          if(!best){info.textContent='Ingen sammenlignbar pris med samme GTIN tilgjengelig.';continue;}
          const qualifies=x.target_price==null||best.price<=Number(x.target_price);
          info.textContent='🏆 Laveste registrerte pris: '+kr(best.price)+' hos '+best.store+
            ' · '+prices.length+' butikker sammenlignet · GTIN '+x.gtin+
            ' · hentet '+new Date().toLocaleString('nb-NO')+
            '. Laveste funnet, ikke nødvendigvis billigst i alle butikker. Ingen annonsert tilbudsstatus bekreftet.'+
            (x.target_price!=null?(qualifies?' ✅ Innenfor din prisgrense.':' 🟡 Over din prisgrense.'):'');
          const comparison=document.createElement('details');comparison.className='price-summary-row';
          const heading=document.createElement('summary');heading.textContent='🏪 Se priser hos '+prices.length+' butikker';comparison.append(heading);
          for(const v of prices){
            const line=document.createElement('div');line.className='muted';
            line.textContent=v.store+' · '+kr(v.price)+(v===best?' · 🥇 Laveste funnet':
              ' · '+kr(v.price-best.price)+' dyrere per pakke');
            comparison.append(line);
          }
          if(prices.length===1){const note=document.createElement('p');note.className='muted';note.textContent='Kun én butikk har sammenlignbar pris. Kan ikke fastslå at dette er billigst totalt.';comparison.append(note);}
          row.append(comparison);
          row.append(btn('🛒 Legg til handlelisten',()=>run(async()=>{
            if(!confirm('Legge til én pakke '+x.product_name+' fra '+best.store+' til '+kr(best.price)+'? Kontroller prisen i butikk.'))return;
            const existing=shopping.find(y=>!y.purchased&&validGtin(y.gtin)===x.gtin);
            if(existing){msg('Varen finnes allerede i handlelisten. Ingen duplikat lagt til.');return;}
            check(await db.from('shopping_items').insert({family_id:family.id,name:x.product_name,quantity:1,unit:'stk',gtin:x.gtin,package_size:x.package_size,price_basis:'package',price:best.price,store:best.store,image_path:x.image_path||null,image_url:x.image_url||best.product.imageUrl||null,added_by:user.id}));
            await refresh();msg('✅ '+x.product_name+' lagt til handlelisten.');
          })));
        }catch(e){info.textContent='⚠️ Prissøk feilet: '+(e.message||String(e));}
      }
      status.textContent='Ferdig. Resultatene er prisobservasjoner fra Kassalapp, ikke automatisk gjennomgåtte reklameaviser.';
    }
    $('watchRefresh').addEventListener('click',()=>run(checkWatchedPrices));
  async function refresh() {
    if (!family) return;
    const [s, p, o] = await Promise.all([
      db
        .from("shopping_items")
        .select("*")
        .eq("family_id", family.id)
        .order("created_at", { ascending: false }),
      db
        .from("pantry_items")
        .select("*")
        .eq("family_id", family.id)
        .order("name"),
      db
        .from("product_offers")
        .select("*")
        .eq("family_id", family.id)
        .lte("valid_from", new Date().toLocaleDateString("sv-SE"))
        .gte("valid_until", new Date().toLocaleDateString("sv-SE"))
        .order("offer_price"),
    ]);
    shopping = check(s);
    await loadFamilyProducts();
    await loadStorePreferences();
    pantry = check(p);
    const locSelect = $("loc");
    [...new Set(pantry.map(x => x.location).filter(Boolean))].forEach(v => {
      if (![...locSelect.options].some(o => o.value === v)) locSelect.add(new Option(v, v));
    });
    offers = check(o);
    const locationResult = await db.from("storage_locations").select("*").eq("family_id",family.id).order("name");
    locations = check(locationResult);
    await loadPackages();
    refreshPackageLocations();
    allStorageNames().forEach(name => {
      if (![...locSelect.options].some(o => o.value === name)) locSelect.add(new Option(name,name));
    });
    render();
    if(typeof loadSavedLists === "function") await loadSavedLists();
    if(typeof loadQuick === "function") await loadQuick();
  }
  function showBestOffer() {
    const target = $("bestOffer");
    if (!target) return;
    target.replaceChildren();
    const name = norm($("name").value);
    if (!name) {
      target.textContent =
        "Skriv inn en vare for å se laveste registrerte tilbudspris.";
      return;
    }
    const today = new Date().toLocaleDateString("sv-SE");
    const matches = offers.filter(
      (x) =>
        norm(x.product_name) === name &&
        x.valid_from <= today &&
        x.valid_until >= today &&
        Number.isFinite(Number(x.offer_price)),
    );
    if (!matches.length) {
      target.textContent =
        "Ingen gyldige, registrerte tilbud på " +
        $("name").value.trim() +
        ". Ordinærpriser og butikkaviser er ikke automatisk koblet til.";
      return;
    }
    matches.sort((a, b) => Number(a.offer_price) - Number(b.offer_price));
    const best = matches[0];
    const title = document.createElement("strong");
    title.textContent =
      "💰 Laveste registrerte tilbud: " +
      kr(Number(best.offer_price)) +
      " hos " +
      best.store;
    const detail = document.createElement("p");
    detail.className = "small";
    detail.textContent =
      (best.brand ? best.brand + " · " : "") +
      (best.package_size || "Pakningsstørrelse ukjent") +
      " · Gyldig til " +
      best.valid_until +
      " · " +
      matches.length +
      " tilbud funnet. Sammenlign samme produkt og størrelse.";
    target.append(title, detail);
    if (best.source_url && /^https:\/\//i.test(best.source_url)) {
      const a = document.createElement("a");
      a.href = best.source_url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = "Åpne tilbudet hos " + best.store;
      target.append(a);
    }
    target.append(
      document.createElement("br"),
      btn("Velg " + best.store, () => {
        $("store").value = best.store;
        $("price").value = best.offer_price;
      }),
    );
  }
    // v40.1: Prisforslag fra eksisterende Kassalapp Edge Function.
    // Forslag lagres ikke automatisk: bruker bekrefter riktig produkt og pakning.

    // Bruk samme produkt- og prisfelter som det fungerende prissøket i Legg til vare.
    const availableStores=['Bunnpris','Coop Extra','Coop Obs','Coop Prix','Europris','Joker','KIWI','MENY','REMA 1000','SPAR'];
    let activeStores=new Set(availableStores.map(x=>x.toLocaleLowerCase('nb-NO')));
    const storeKey=v=>String(v||'').trim().toLocaleLowerCase('nb-NO');
    const allowedStore=v=>activeStores.has(storeKey(v));
    async function loadStorePreferences(){
      const r=await db.from('family_store_preferences').select('enabled_stores').eq('family_id',family.id).maybeSingle();
      if(r.error){console.warn('Butikkinnstillinger ikke tilgjengelig. Kjør SQL for 40.2.22.3.',r.error);return;}
      if(r.data){activeStores=new Set((r.data.enabled_stores||[]).map(storeKey));}
      renderStorePreferences();priceCache.clear();
    }
    function renderStorePreferences(){
      const box=$('familyStores');if(!box)return;
      box.replaceChildren();
      for(const store of availableStores){
        const label=document.createElement('label');label.style.cssText='display:flex;align-items:center;gap:9px;padding:6px 2px';
        const input=document.createElement('input');input.type='checkbox';input.value=store;input.checked=allowedStore(store);input.style.width='auto';
        label.append(input,document.createTextNode(store));box.append(label);
      }
    }
    async function saveStorePreferences(){
      const enabled=[...$('familyStores').querySelectorAll('input:checked')].map(x=>x.value);
      if(!enabled.length){alert('Velg minst én butikk.');return;}
      check(await db.from('family_store_preferences').upsert({family_id:family.id,enabled_stores:enabled,updated_at:new Date().toISOString()},{onConflict:'family_id'}));
      activeStores=new Set(enabled.map(storeKey));priceCache.clear();lastPriceReport=null;
      $('familyStoresStatus').textContent='✅ Lagret for familien. Nye prissøk bruker bare valgte butikker.';
      render();
    }
    $('saveFamilyStores')?.addEventListener('click',()=>run(saveStorePreferences));
    const priceCache = new Map();
    function priceCandidates(item) {
      const product = item.product || item;
      const candidates = Array.isArray(product.prices) ? [...product.prices] :
        Array.isArray(item.prices) ? [...item.prices] : [];
      if (product.current_price != null)
        candidates.push({current_price:product.current_price,store:product.store});
      else if (!candidates.length && product.price != null)
        candidates.push({price:product.price,store:product.store || product.store_name});
      const storeLabel = v => typeof v === 'string' ? v : v && typeof v === 'object' ?
        String(v.name || v.store_name || v.chain || v.vendor || v.code || 'Butikk ikke oppgitt') : 'Butikk ikke oppgitt';
      return candidates.map(v => ({price:Number(v.price ?? v.current_price ?? v.amount),
        store:storeLabel(v.store || v.store_name || v.vendor || product.store)}))
        .filter(v => Number.isFinite(v.price) && v.price >= 0 && allowedStore(v.store))
        .sort((a,b)=>a.price-b.price);
    }
    // Konservativ relevansvurdering. Treff som ikke er tydelige matches blir ikke anbefalt.
    function matchProduct(query, item) {
      const q=norm(query).toLowerCase().trim();
      const title=norm(item.label).toLowerCase().trim();
      const terms=q.split(/\s+/).filter(t=>t.length>1);
      if(!terms.length)return 0;
      const exclusions={
        lime:['tacotopping','lime &','lime og','drikk','brus','juice','sirup'],
        mango:['smoothie','drikk','brus','juice','summer breeze','yoghurt'],
        ost:['pastasalat','skinke','ostekake','ostepop','ostehøvel','dressing'],
        salat:['salatdressing','salatost','blandet salat','pastasalat','potetsalat'],
        agurk:['syltet','sylteagurk','agurkmix','agurksalat'],
        melk:['sjokolade','kokosmelk','havremelk','kaffemelk','melkesjokolade','kefir'],
        kjøttdeig:['saus','krydder','pizza','vegetar']
      };
      // Sterke sperrer mot varer i feil kategori. Konservativt: heller ingen pris enn feil pris.
      const freshProduce = new Set(['agurk','mango','lime','avokado','salat','tomat','paprika','banan','eple','appelsin','sitron']);
      const categoryWords = [
        'tonic','drikke','drikk','juice','nektar','brus','smoothie','cocktail','mocktail',
        'soda','saft','øl','julebrus','energidrikk','iste','sirup','lemonade',
        'gelé','gele','jelly','godteri','drops','sjokolade','dessert','iskrem',
        'smak','aroma','topping','dressing','krydder','saus','syltet','pickles',
        'gryte','suppe','pastasalat','bønner','bonner','chips','snacks','yoghurt',
        'kake','muffins','kjeks','krem','syltetøy','syltetoy'
      ];
      if(freshProduce.has(q) && categoryWords.some(w=>title.includes(w)))return 0;
      if(q==='ost' && ['burger','smelteost','ostepop','pastasalat','dressing','saus','kremost','pizza'].some(w=>title.includes(w)))return 0;
      if(q==='kjøttdeig' && ['pr kg','per kg'].some(w=>title.includes(w)))return 1; // Kilopris kan ikke brukes som pakkepris.
      if((exclusions[q]||[]).some(t=>title.includes(t)))return 0;
      const found=terms.filter(t=>new RegExp('(^|[^a-zæøå])'+t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'([^a-zæøå]|$)','i').test(title));
      if(found.length!==terms.length)return 0;
      const exact=title===q || title.startsWith(q+' ');
      return exact ? 3 : title.includes(q) ? 2 : 1;
    }
    function comparableUnitPrice(item) {
      // Beregn kun når mengden er eksplisitt oppgitt og er en enkel pakning.
      const text=[item.size,item.label].filter(Boolean).join(' ');
      const m=text.match(/(?:^|\s)(\d+(?:[.,]\d+)?)\s*(kg|g|liter|l|ml)\b/i);
      if(!m)return '';
      const value=Number(m[1].replace(',','.'));
      const unit=m[2].toLowerCase();
      const amount=unit==='g'||unit==='ml'?value/1000:value;
      if(!Number.isFinite(amount)||amount<=0||amount>100)return '';
      const target=unit==='kg'||unit==='g'?'kg':'liter';
      return ' · '+kr(item.best.price/amount)+' per '+target+' (beregnet)';
    }
    function validGtin(value){
      const t=String(value??'').replace(/\s/g,'');
      if(!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(t))return null;
      let sum=0;
      for(let i=t.length-2,m=3;i>=0;i--,m=m===3?1:3)sum+=Number(t[i])*m;
      return (10-sum%10)%10===Number(t.at(-1))?t:null;
    }
    function gtinDetails(entry){
      const product=entry?.product || entry || {};
      const candidates=[product.ean,product.gtin,product.barcode,product.ean13,
        product.ean_code,product.gtin13,product.product_ean,
        entry?.ean,entry?.gtin,entry?.barcode,entry?.ean13];
      for(const value of candidates){
        if(value===undefined || value===null || String(value).trim()==='')continue;
        const raw=String(value).trim();
        const gtin=validGtin(raw);
        return {gtin,raw,status:gtin?'Gyldig GTIN':'Ugyldig GTIN eller uventet format'};
      }
      return {gtin:null,raw:null,status:'GTIN mangler i produktdata'};
    }
    function packageInfo(text){
      const m=String(text||'').match(/(?:^|[^\d])(\d+(?:[.,]\d+)?)\s*(kg|g|liter|l|ml)\b/i);
      if(!m)return null;
      const n=Number(m[1].replace(',','.'));const u=m[2].toLowerCase();
      if(!(n>0))return null;
      return {quantity:n,unit:u};
    }
    function shoppingLineTotal(x){
      if(x.price==null || !Number.isFinite(Number(x.price)))return null;
      const q=Number(x.quantity),p=Number(x.price);
      if(!Number.isFinite(q))return null;
      if(x.price_basis==='package'){
        const info=packageInfo(x.package_size);
        if(x.unit==='stk'||x.unit==='pakker'||x.unit==='pk')return p*q;
        if(!info)return null;
        const mass=['kg','g'].includes(x.unit)&&['kg','g'].includes(info.unit);
        const vol=['l','liter','ml'].includes(x.unit)&&['l','liter','ml'].includes(info.unit);
        if(!mass&&!vol)return null;
        const toBase=(v,u)=>u==='g'||u==='ml'?v/1000:v;
        return p*toBase(q,x.unit)/toBase(info.quantity,info.unit);
      }
      return p*q; // eldre manuelle priser: opprinnelig pris per oppgitt enhet
    }
    async function fetchPriceSuggestions(name) {
      const key=norm(name);
      if(key.length<2)throw Error('Varenavnet må ha minst 2 tegn.');
      const cached=priceCache.get(key);
      if(cached && Date.now()-cached.time<5*60*1000)return cached.items;
      const sessionResult=await db.auth.getSession();
      if(sessionResult.error || !sessionResult.data.session)throw Error('Logg inn for å søke etter priser.');
      const res=await db.functions.invoke('kassalapp-priser',{body:{vare:name}});
      if(res.error){
        let detail=res.error.message || 'Ukjent feil';
        try{if(res.error.context){const j=await res.error.context.json();detail=j.error || j.message || detail;}}catch(e){}
        throw Error(detail);
      }
      if(res.data?.error)throw Error(String(res.data.error));
      const raw=Array.isArray(res.data?.produkter)?res.data.produkter:Array.isArray(res.data?.data)?res.data.data:[];
      const items=[];
      for(const entry of raw.slice(0,60)){
        const product=entry.product || entry;
        const label=String(product.name || product.product_name || product.title || 'Ukjent produkt');
        const size=String(product.weight || product.size || product.package_size || '');
        const brand=String(product.brand || product.brand_name || '');
        const prices=priceCandidates(entry);
        const imageValue=typeof product.image === 'string' ? product.image :
          product.image && typeof product.image === 'object' ? (product.image.url || product.image.src || '') : '';
        const imageUrl=safeImage(imageValue);
        const gtinCheck=gtinDetails(entry);
        const gtin=gtinCheck.gtin;
        if(prices.length)items.push({label,size,brand,best:prices[0],prices,imageUrl,gtin,gtinCheck});
      }
      items.forEach(item=>item.matchScore=matchProduct(name,item));
      items.sort((a,b)=>b.matchScore-a.matchScore || a.best.price-b.best.price);
      priceCache.set(key,{time:Date.now(),items});
      return items;
    }
      // v40.2.13: prices are suggestions, not saved shopping prices.
      let lastPriceReport=null;
      function priceStatusFor(x){return lastPriceReport?.report.find(r=>String(r.item.id)===String(x.id))||null;}

      // Family-shared approved product identities. Prices remain live suggestions.
      let familyProducts=[];
      async function loadFamilyProducts(){
        const r=await db.from('family_products').select('*').eq('family_id',family.id);
        if(r.error){console.warn('Produktregister ikke tilgjengelig. Kjør SQL for v40.2.18.',r.error);familyProducts=[];return;}
        familyProducts=r.data||[];
      }
      function registeredProduct(x){
        const gtin=validGtin(x.gtin);
        if(gtin)return familyProducts.find(p=>p.gtin===gtin)||null;
        return familyProducts.find(p=>p.alias_key===norm(x.name))||null;
      }
      function productFavorite(x){return !!registeredProduct(x)?.is_favorite;}
      function packageLabel(x){
        const raw=x.package_size||registeredProduct(x)?.package_size||x.name||'';
        const m=packageInfo(raw);
        if(!m)return x.package_size||registeredProduct(x)?.package_size||'ukjent';
        const base=m.unit==='ml'?m.quantity/1000:m.unit==='g'?m.quantity/1000:m.quantity;
        const unit=['ml','liter','l'].includes(m.unit)?'l':'kg';
        return (Math.round(base*1000)/1000).toLocaleString('nb-NO')+' '+unit;
      }
      async function toggleProductFavorite(x){
        const code=validGtin(x.gtin)||validGtin(registeredProduct(x)?.gtin);
        if(!code){alert('Velg og godkjenn produkt med GTIN før favorittmerking.');return;}
        const existing=registeredProduct({...x,gtin:code});
        const alias=existing?.alias_key||norm(x.name);
        const row={family_id:family.id,alias_key:alias,gtin:code,product_name:existing?.product_name||x.name,
          package_size:existing?.package_size||x.package_size||null,image_url:existing?.image_url||x.image_url||null,
          is_favorite:!existing?.is_favorite,updated_at:new Date().toISOString()};
        check(await db.from('family_products').upsert(row,{onConflict:'family_id,alias_key'}));
        await loadFamilyProducts();render();
        if(activeSavedList)renderSavedItems();
      }
      function identifiedItem(x){
        const p=registeredProduct(x);
        return p?{...x,gtin:validGtin(x.gtin)||p.gtin,package_size:x.package_size||p.package_size,name:p.product_name||x.name}:x;
      }
      async function rememberFamilyProduct(alias,offer){
        const code=validGtin(offer.gtin);if(!code)return;
        const row={family_id:family.id,alias_key:norm(alias),gtin:code,product_name:offer.label,
          package_size:offer.size||null,image_url:offer.imageUrl||null,is_favorite:registeredProduct({name:alias,gtin:code})?.is_favorite||false,updated_at:new Date().toISOString()};
        check(await db.from('family_products').upsert(row,{onConflict:'family_id,alias_key'}));
        await loadFamilyProducts();
      }
      function compatiblePrice(item,offer){
        const code=validGtin(item.gtin);
        if(!code||validGtin(offer.gtin)!==code)return false;
        if(item.package_size&&offer.size){
          const a=packageInfo(item.package_size),b=packageInfo(offer.size);
          if(a&&b&&(a.unit!==b.unit||Math.abs(a.quantity-b.quantity)>0.000001))return false;
        }
        return true;
      }
      function safeLineCost(x,price){
        if(!Number.isFinite(price)||price<0)return null;
        const q=Number(x.quantity);
        if(!Number.isFinite(q)||q<=0)return null;
        if(['stk','pakker','pk'].includes(x.unit))return q*price;
        // Do not invent conversion from weight/volume to package count.
        return null;
      }
      async function priceEntireShoppingList(){
        lastPriceReport=null;
        const box=$('allPriceResults');box.hidden=false;box.replaceChildren();
        const rows=shopping.filter(x=>!x.purchased&&!x.transferred);
        if(!rows.length){box.textContent='Ingen varer som gjenstår.';return;}
        const title=document.createElement('h4');title.textContent='💰 Prisforslag for hele handlelisten';box.append(title);
        const stamp=document.createElement('p');stamp.className='muted';box.append(stamp);
        const report=[];
        const unique=[...new Set(rows.map(x=>norm(identifiedItem(x).name)))];
        const looked=new Map();
        for(let i=0;i<unique.length;i++){
          stamp.textContent='Søker '+(i+1)+' av '+unique.length+' produkter ...';
          try{looked.set(unique[i],{offers:await fetchPriceSuggestions(identifiedItem(rows.find(x=>norm(identifiedItem(x).name)===unique[i])).name)});}
          catch(e){looked.set(unique[i],{error:e.message||String(e)});}
        }
        const date=new Date();
        stamp.textContent='Hentet '+date.toLocaleString('nb-NO')+' · Priser er forslag, ikke bekreftede dagspriser.';
        for(const x of rows){
          const identity=identifiedItem(x);
          const found=looked.get(norm(identity.name));
          const exact=(found?.offers||[]).filter(o=>compatiblePrice(identity,o));
          const options=exact.flatMap(o=>o.prices.map(v=>({...v,product:o})))
            .filter(v=>v.store&&v.store!=='Butikk ikke oppgitt'&&Number.isFinite(v.price)&&v.price>=0);
          const stores=new Map();
          for(const v of options){const prior=stores.get(v.store);if(!prior||v.price<prior.price)stores.set(v.store,v);}
          const best=[...stores.values()].sort((a,b)=>a.price-b.price)[0]||null;
          const cost=best?safeLineCost(x,best.price):null;
          report.push({item:x,stores,best,cost,error:found?.error||null});
          const line=document.createElement('details');line.className='row price-summary-row';
          const heading=document.createElement('summary');
          heading.textContent=x.name+' · '+x.quantity+' '+x.unit+' · '+(cost!==null?kr(cost)+' hos '+best.store:best?'⚠️ Pakningsberegning må kontrolleres':'⚠️ Ingen bekreftet GTIN-pris');
          const detail=document.createElement('p');detail.className='muted';
          detail.textContent=found?.error?'Søk feilet: '+found.error:best?'Samme GTIN: '+(identity.gtin||'ukjent')+' · '+[...stores.values()].sort((a,b)=>a.price-b.price).map(v=>v.store+' '+kr(v.price)+' per pakke').join(' · '):'Ingen sikkert GTIN-treff. Bruk Finn pris på varen for manuell kontroll.';
          const coverage=document.createElement('p');coverage.className='muted';coverage.textContent='Sammenlignbare priser fra '+stores.size+' butikk(er): '+([...stores.keys()].join(', ')||'ingen')+'. '+(best?'Laveste funnet blant disse, ikke nødvendigvis alle butikker.':'Ingen sikker prissammenligning.');
          line.append(heading,detail,coverage);box.append(line);
        }
        lastPriceReport={date,report};render();
        const known=report.filter(r=>r.cost!==null);
        const total=known.reduce((sum,r)=>sum+r.cost,0);
        const summary=document.createElement('div');summary.className='notice';
        summary.textContent='Billigste kombinasjon: kjent delsum '+kr(total)+' for '+known.length+' av '+report.length+' varelinjer. Resten mangler sikker pris eller sammenlignbar pakning.';
        box.append(summary);
        const select=document.createElement('select');select.setAttribute('aria-label','Sammenlign med én butikk');
        select.add(new Option('Velg én butikk for sammenligning',''));
        const allStores=[...new Set(report.flatMap(r=>[...r.stores.keys()]))].sort();
        allStores.forEach(store=>select.add(new Option(store,store)));
        const comparison=document.createElement('p');comparison.className='muted';
        select.addEventListener('change',()=>{
          const store=select.value;
          if(!store){comparison.textContent='';return;}
          const priced=report.map(r=>({r,v:r.stores.get(store)})).filter(z=>z.v&&safeLineCost(z.r.item,z.v.price)!==null);
          const sum=priced.reduce((a,z)=>a+safeLineCost(z.r.item,z.v.price),0);
          comparison.textContent='I '+store+': kjent delsum '+kr(sum)+' for '+priced.length+' av '+report.length+' varelinjer. '+
            (priced.length===report.length&&known.length===report.length?'Merkostnad mot billigste kombinasjon: '+kr(sum-total)+'.':'Ingen sikker totalpris eller besparelse kan beregnes før alle varer har sammenlignbare priser.');
        });
        box.append(select,comparison);
        const note=document.createElement('p');note.className='muted';note.textContent='Ingen priser, butikker eller GTIN endres automatisk. Bruk Finn pris for å godkjenne et produkt.';box.append(note);
      }
    let activePricePanel = null;
    function closePricePanel() {
      if(activePricePanel){activePricePanel.hidden=true;activePricePanel.replaceChildren();activePricePanel=null;}
    }
    async function suggestShoppingPrice(x, area) {
      if(activePricePanel && activePricePanel !== area)closePricePanel();
      activePricePanel=area;
      area.hidden=false;area.replaceChildren();
      const closeButton=btn('✖ Lukk prisoversikt',closePricePanel);
      area.append(closeButton);
      const content=document.createElement('div');area.append(content);
      content.textContent='Søker priser hos Kassalapp ...';
      try{
        let preferred=null;
        try{preferred=JSON.parse(localStorage.getItem('familieapp-approved-products-v1-'+family.id)||'{}')[norm(x.name)];}catch(e){}
        const familyChoice=registeredProduct(x);
        const items=await fetchPriceSuggestions(familyChoice?.product_name||preferred?.label||x.name);
        if(activePricePanel !== area || !area.isConnected)return;
        content.replaceChildren();
        const note=document.createElement('p');note.className='muted';
        note.textContent='Velg samme produkt og pakningsstørrelse. Prisene er registrerte Kassalapp-priser og kan avvike i din butikk. Pris per pakke må passe mengdeenheten i handlelisten.';
        content.append(note);
        if(preferred){const hint=document.createElement('p');hint.className='notice';hint.textContent='❤️ Tidligere godkjent på denne enheten: '+preferred.label+' (GTIN '+(preferred.gtin||'ukjent')+'). Kontroller før du velger.';content.append(hint);}
        if(!items.length){content.append(document.createTextNode('Ingen registrerte priser tilgjengelig for søket.'));return;}
        const matched=items.filter(i=>i.matchScore>=2 && (!x.gtin || i.gtin===x.gtin));
        const warning=document.createElement('p');warning.className='muted';
        warning.textContent='Prisforslag er ikke bekreftede varer. Kontroller merke, mengde og om beløpet gjelder pakke eller kg/liter.';
        content.append(warning);
        if(x.gtin){const tag=document.createElement('p');tag.textContent='GTIN knyttet til varen: '+x.gtin+'. Viser bare treff med samme GTIN.';content.append(tag);}
        if(!matched.length){const warning=document.createElement('p');warning.textContent='⚠️ Ingen sikre produktreff. Ingen pris anbefales automatisk. Søk mer spesifikt, for eksempel merke og størrelse.';content.append(warning);}

        for(const item of (matched.length ? matched : (x.gtin ? [] : items.slice(0,8))).slice(0,15)){
          const line=document.createElement('div');line.className='row';
          const text=document.createElement('div');
          text.textContent=[item.label,item.brand,item.size].filter(Boolean).join(' · ')+' | '+kr(item.best.price)+' per pakke hos '+item.best.store+(item.gtin?' · GTIN '+item.gtin:' · '+item.gtinCheck.status+(item.gtinCheck.raw?' ('+item.gtinCheck.raw+')':''))+comparableUnitPrice(item)+(item.matchScore<2?' · ⚠️ Usikkert treff':'');
          if(item.imageUrl){
            const preview=document.createElement('img');preview.src=item.imageUrl;
            preview.alt='Produktbilde: '+item.label;preview.loading='lazy';
            preview.referrerPolicy='no-referrer';
            preview.style.cssText='width:56px;height:56px;object-fit:contain;border-radius:8px;margin-right:8px';
            line.prepend(preview);
          }
          const choose=btn('Bruk denne prisen og butikken',()=>run(async()=>{
            const manualChoice=item.matchScore<2 || (x.gtin && validGtin(x.gtin)!==validGtin(item.gtin));
            if(manualChoice){
              const details='Du velger manuelt et usikkert produktforslag.\n\nFra handlelisten: '+x.name+' ('+x.quantity+' '+x.unit+')'+
                '\nValgt produkt: '+item.label+'\nPakning: '+(item.size||'ikke oppgitt')+
                '\nGTIN: '+(item.gtin||'mangler')+'\nPris: '+kr(item.best.price)+' hos '+item.best.store+
                '\n\nKontroller at dette er riktig vare og at antallet gjelder pakker, ikke enkeltpoteter eller kg. Vil du bruke dette produktet?';
              if(!confirm(details))return;
            }
            if(item.best.store === 'Butikk ikke oppgitt'){msg('Butikk mangler for dette treffet. Velg et annet produkt.');return;}
            if(!confirm('Bruke '+kr(item.best.price)+' hos '+item.best.store+' for '+x.name+'? Kontroller at mengde og pakning stemmer.'))return;
            // Behold eget bilde (image_path) eller tidligere valgt bilde (image_url).
            const info=packageInfo(item.size||item.label);
            if(!item.gtin && !confirm('GTIN mangler. Produktet kan ikke sammenlignes sikkert mellom butikker. Vil du likevel lagre prisforslaget?'))return;
            if(x.unit!=='stk' && x.unit!=='pakker' && x.unit!=='pk' && !info){msg('Pakningsstørrelse mangler. Kan ikke beregne riktig linjesum for '+x.unit+'.');return;}
            const updates={name:item.label,price:item.best.price,store:item.best.store,gtin:item.gtin||x.gtin||null,package_size:item.size||item.label,price_basis:'package'};
            if(!x.image_path && !x.image_url && item.imageUrl)updates.image_url=item.imageUrl;
            check(await db.from('shopping_items').update(updates)
              .eq('id',x.id).eq('family_id',family.id));
            try{
              const key='familieapp-approved-products-v1-'+family.id;
              const known=JSON.parse(localStorage.getItem(key)||'{}');
              known[norm(x.name)]={label:item.label,gtin:item.gtin||null,size:item.size||null};
              localStorage.setItem(key,JSON.stringify(known));
            }catch(e){console.warn('Kunne ikke lagre lokal produktpreferanse',e);}
            try{await rememberFamilyProduct(x.name,item);}catch(e){console.warn('Produktet ble lagret på handlelisten, men ikke i familiens produktregister',e);}
            closePricePanel();await refresh();msg('✅ Pris og butikk oppdatert for '+x.name+(item.gtin?' · GTIN '+item.gtin:' · GTIN ikke tilgjengelig')+'.');
          }));
          line.append(text,choose);content.append(line);
        }
      }catch(e){if(activePricePanel===area)content.textContent='⚠️ '+(e?.message || String(e));}
    }
    async function searchAllShoppingPrices(){
      const rows=shopping.filter(x=>!x.purchased);
      const results=$('allPriceResults');results.hidden=false;results.replaceChildren();
      if(!rows.length){results.textContent='Ingen varer som gjenstår.';return;}
      const names=[...new Set(rows.map(x=>x.name))].slice(0,20);
      const status=document.createElement('p');results.append(status);
      for(let i=0;i<names.length;i++){
        status.textContent='Søker '+(i+1)+' av '+names.length+' varer ...';
        const row=document.createElement('details');row.className='row price-summary-row';
        const title=document.createElement('summary');title.textContent=names[i];row.append(title);
        try{
          const found=await fetchPriceSuggestions(names[i]);
          const relevant=found.filter(v=>v.matchScore>=2 && v.gtin && (!rows.find(x=>x.name===names[i])?.gtin || v.gtin===rows.find(x=>x.name===names[i]).gtin));
          if(relevant.length){
            const item=relevant[0];
            const detail=document.createElement('div');detail.className='muted';
            detail.textContent=(rows.find(x=>x.name===names[i])?.gtin===item.gtin?'✅ Samme GTIN, kontroller pakning: ':'⚠️ Mulig treff, ikke bekreftet: ')+kr(item.best.price)+' · '+item.best.store+' · '+item.label+(item.size?' · '+item.size:'')+comparableUnitPrice(item);
            row.append(detail);title.textContent += ' · '+kr(item.best.price)+' · '+item.best.store;
          }else row.append(document.createTextNode(' · Ingen tilstrekkelig relevante treff / pris ikke tilgjengelig'));
        }catch(e){row.append(document.createTextNode(' · Søk feilet: '+e.message));}
        results.append(row);
      }
      status.textContent='Søk ferdig. Dette er forslag, ikke automatisk bekreftede varepriser. Bruk «Finn pris og butikk» på en vare for å velge korrekt produkt.';
      if(names.length<new Set(rows.map(x=>x.name)).size)status.textContent+=' Kun de første 20 varenavnene er søkt.';
    }
    $('allPriceSearch')?.addEventListener('click',()=>run(priceEntireShoppingList));

    // v40.2.15: Review incomplete lists without changing products silently.
    let readyCandidates=[];
    async function prepareShoppingList(){
      const panel=$('readyResults');panel.hidden=false;panel.replaceChildren();
      const rows=shopping.filter(x=>!x.purchased);
      if(!rows.length){panel.textContent='Ingen varer å klargjøre.';return;}
      const heading=document.createElement('h4');heading.textContent='✨ Produktforslag til handlelisten';panel.append(heading);
      const info=document.createElement('p');info.className='muted';info.textContent='Forslag fra Kassalapp. Ingen varer endres før du godkjenner. Bare treff med samme GTIN kan godkjennes samlet.';panel.append(info);
      const progress=document.createElement('p');panel.append(progress);
      const list=document.createElement('div');panel.append(list);
      readyCandidates=[];
      for(let i=0;i<rows.length;i++){
        const x=rows[i];progress.textContent='Søker '+(i+1)+' av '+rows.length+' ...';
        const row=document.createElement('div');row.className='row';
        const title=document.createElement('strong');title.textContent=x.name+' · '+x.quantity+' '+x.unit;row.append(title);
        const detail=document.createElement('div');detail.className='muted';row.append(detail);
        list.append(row);
        try{
          const offers=await fetchPriceSuggestions(x.name);
          const exact=offers.filter(o=>compatiblePrice(x,o)&&o.matchScore>=2&&o.best?.store&&o.best.store!=='Butikk ikke oppgitt');
          const candidates=exact.length?exact:offers.slice(0,8);
          if(!candidates.length){detail.textContent='🔴 Ingen godt nok produktforslag. Beholdes uendret.';continue;}
          const select=document.createElement('select');select.style.width='100%';
          const initial=document.createElement('option');initial.value='';initial.textContent='Velg produkt (ingen endring)';select.append(initial);
          candidates.forEach((o,j)=>{const opt=document.createElement('option');opt.value=String(j);opt.textContent=o.label+' · '+(o.size||'pakning ukjent')+' · '+kr(o.best.price)+' · '+o.best.store+(exact.includes(o)?' · GTIN bekreftet':' · kontroller');select.append(opt);});
          const exactOnly=exact.length===1&&candidates[0]===exact[0];
          if(exactOnly)select.value='0';
          const preview=document.createElement('div');preview.className='muted';
          function showPreview(){
            preview.replaceChildren();const o=candidates[Number(select.value)];
            if(select.value===''||!o){preview.textContent='Ingen produkt valgt.';return;}
            if(o.imageUrl){const img=document.createElement('img');img.src=o.imageUrl;img.alt='Produktbilde';img.style.cssText='height:48px;width:48px;object-fit:contain';preview.append(img);}
            preview.append(document.createTextNode(' GTIN: '+(o.gtin||'ukjent')+' · '+(exact.includes(o)?'🟢 Samme GTIN':'🟡 Må kontrolleres')));
          }
          select.addEventListener('change',showPreview);row.append(select,preview);showPreview();
          readyCandidates.push({x,candidates,exact,select});
        }catch(e){detail.textContent='⚠️ Søk feilet: '+(e.message||String(e));}
      }
      progress.textContent='Ferdig. '+readyCandidates.length+' varer har produktforslag.';
      const safe=btn('✅ Godkjenn sikre GTIN-treff',()=>run(()=>applyReadySuggestions(true)));panel.append(safe);
      const chosen=btn('✅ Bruk valgte produktforslag',()=>run(()=>applyReadySuggestions(false)));panel.append(chosen);
      const price=btn('💰 Vis prissammenligning',()=>run(priceEntireShoppingList));panel.append(price);
    }
    async function applyReadySuggestions(onlySafe){
      const selected=readyCandidates.filter(r=>r.select.value!=='' && (!onlySafe||r.exact.includes(r.candidates[Number(r.select.value)])));
      if(!selected.length){msg('Ingen '+(onlySafe?'sikre':'valgte')+' produktforslag.');return;}
      if(!confirm('Oppdatere '+selected.length+' varer med valgt produkt, GTIN, pris og butikk? Sjekk pakningsstørrelse og tilbud først.'))return;
      let done=0,failed=[];
      for(const r of selected){
        const o=r.candidates[Number(r.select.value)];
        if(!r.exact.includes(o)&&!confirm('Usikkert treff: '+r.x.name+' → '+o.label+' ('+(o.size||'ukjent pakning')+'). Er dette riktig produkt?'))continue;
        if(!o.gtin&&!confirm('GTIN mangler for '+o.label+'. Vil du likevel bruke dette forslaget?'))continue;
        const update={name:o.label,price:o.best.price,store:o.best.store,price_basis:'package',package_size:o.size||o.label};
        if(o.gtin)update.gtin=o.gtin;
        if(!r.x.image_path&&!r.x.image_url&&o.imageUrl)update.image_url=o.imageUrl;
        try{check(await db.from('shopping_items').update(update).eq('id',r.x.id).eq('family_id',family.id));
          try{await rememberFamilyProduct(r.x.name,o);}catch(e){console.warn('Produktregister kunne ikke oppdateres',e);}done++;}
        catch(e){failed.push(r.x.name+': '+(e.message||String(e)));}
      }
      await refresh();$('readyResults').hidden=true;
      msg('✅ Oppdatert '+done+' varer.'+(failed.length?' Feil: '+failed.join('; '):''));
    }
    $('readyShopping')?.addEventListener('click',()=>run(prepareShoppingList));

  function person(id) {
    return (
      members.find((x) => x.user_id === id)?.display_name || "Familiemedlem"
    );
  }
  // Gjenkjenner mulig tilsvarende vare, men slår aldri automatisk sammen merker.
  function category(name) {
    const words = norm(name).replace(/[^a-z0-9æøå]+/g, " ").split(" ");
    if (words.includes("egg")) return "egg";
    if (words.some(w => w.startsWith("lettmelk"))) return "lettmelk";
    if (words.includes("melk")) return "melk";
    return null;
  }
  function similarStock(name, unit) {
    const type = category(name);
    return type ? pantry.filter(x => Number(x.quantity) > 0 && category(x.name) === type &&
      !(norm(x.name) === norm(name) && x.unit === unit)) : [];
  }
  function safeImage(value) {
    const raw = typeof value === "string" ? value : value?.url || value?.src || "";
    try { const url = new window.URL(raw); return url.protocol === "https:" ? url.href : null; }
    catch { return null; }
  }
  function imageNode(url, name) {
    const img = document.createElement("img");
    img.alt = "Produktbilde av " + name;
    img.loading = "lazy";
    img.style.cssText = "width:76px;height:76px;object-fit:contain;float:left;margin:0 12px 8px 0;border-radius:8px;background:#eef3ee";
    img.src = safeImage(url) || "./icon.svg";
    img.addEventListener("error", () => { img.onerror = null; img.src = "./icon.svg"; });
    return img;
  }
  function stockOf(name, unit) {
    return pantry
      .filter((x) => norm(x.name) === norm(name) && x.unit === unit)
      .reduce((s, x) => s + Number(x.quantity), 0);
  }
  const imageCache = new Map();
  async function imageFor(record) {
    if (record.image_path) {
      const cached = imageCache.get(record.image_path);
      if (cached && cached.expires > Date.now()) return cached.url;
      const res = await db.storage.from("family-images").createSignedUrl(record.image_path, 3600);
      if (res.error) return safeImage(record.image_url);
      imageCache.set(record.image_path, {url:res.data.signedUrl, expires:Date.now()+45*60000});
      return res.data.signedUrl;
    }
    return safeImage(record.image_url);
  }
  async function uploadPhoto(file) {
    if (!file) return null;
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 4*1024*1024 || !file.size)
      throw Error("Velg JPG, PNG eller WebP under 4 MB.");
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `${family.id}/${crypto.randomUUID()}.${ext}`;
    check(await db.storage.from("family-images").upload(path,file,{contentType:file.type,upsert:false}));
    return path;
  }
  async function setPhoto(table, record, file) {
    const path = await uploadPhoto(file);
    if (!path) return;
    try {
      check(await db.from(table).update({image_path:path}).eq("id",record.id).eq("family_id",family.id));
    } catch(e) { await db.storage.from("family-images").remove([path]); throw e; }
    imageCache.delete(record.image_path);
    if (table === "pantry_items") await refresh(); else await loadPackages();
    msg("✅ Bildet er lagret.");
  }
  async function setShoppingPhoto(record,file) {
    const path=await uploadPhoto(file);
    if(!path)return;
    try {check(await db.from("shopping_items").update({image_path:path}).eq("id",record.id).eq("family_id",family.id));}
    catch(e){await db.storage.from("family-images").remove([path]);throw e;}
    await refresh();msg("✅ Bildet er lagret på handlelisten.");
  }
  function shoppingPhotoControls(record) {
    const wrap=document.createElement("span");
    for(const [label,capture] of [["📸 Ta bilde",true],["🖼️ Velg bilde",false]]) {
      const input=document.createElement("input");input.type="file";input.accept="image/jpeg,image/png,image/webp";
      if(capture)input.setAttribute("capture","environment");input.hidden=true;
      input.addEventListener("change",()=>run(async()=>{if(input.files?.[0])await setShoppingPhoto(record,input.files[0]);input.value="";}));
      wrap.append(btn(label,()=>input.click()),input);
    }
    return wrap;
  }
  function photoControls(table,record) {
    const wrap=document.createElement("span");
    const input=document.createElement("input");input.type="file";input.accept="image/jpeg,image/png,image/webp";
    input.style.display="none";
    input.addEventListener("change",()=>run(async()=>{if(input.files?.[0])await setPhoto(table,record,input.files[0]);input.value="";}));
    const camera=document.createElement("input");camera.type="file";camera.accept="image/*";camera.setAttribute("capture","environment");camera.style.display="none";
    camera.addEventListener("change",()=>run(async()=>{if(camera.files?.[0])await setPhoto(table,record,camera.files[0]);camera.value="";}));
    wrap.append(btn("📸 Ta bilde",()=>camera.click()),camera,
      btn("🖼️ Velg bilde",()=>input.click()),input);
    if (record.image_path || record.image_url) wrap.append(btn("Fjern bilde",()=>run(async()=>{
      if(!confirm("Fjerne bildet fra varen?"))return;
      check(await db.from(table).update({image_path:null,...(table==="pantry_items"?{image_url:null}:{})}).eq("id",record.id).eq("family_id",family.id));
      if(table==="pantry_items")await refresh();else await loadPackages();
    })));
    return wrap;
  }
  async function showPhoto(row,record) {
    const url=await imageFor(record);
    if (url) {row.prepend(imageNode(url,record.name));row.style.display="flow-root";}
  }
  async function addStock(name, quantity, unit, location, imageUrl = null, imagePath = null, expiryDate = null, identity = null) {
    const existing = pantry.find(
      (x) =>
        norm(x.name) === norm(name) &&
        x.unit === unit &&
        x.location === location && (x.expiry_date || null) === (expiryDate || null),
    );
    if (existing)
      check(
        await db
          .from("pantry_items")
          .update({
            quantity: Number(existing.quantity) + quantity,
            // Keep a manually uploaded photo; only fill an empty product-image URL.
            ...(!existing.image_path && !existing.image_url && imageUrl
              ? { image_url: imageUrl } : {}),
            ...(imagePath && !existing.image_path ? { image_path: imagePath } : {}),
              ...(!existing.gtin && validGtin(identity?.gtin) ? {gtin:validGtin(identity.gtin),package_size:identity.package_size||null} : {}),
              ...(identity?.price!=null ? {last_purchase_price:identity.price,last_purchase_store:identity.store||null} : {}),
            updated_at: new Date().toISOString(),
          })
          .eq("id", existing.id)
          .eq("family_id", family.id),
      );
    else
      check(
        await db
          .from("pantry_items")
          .insert({ family_id: family.id, name, quantity, unit, location, image_url:imageUrl, image_path:imagePath, expiry_date:expiryDate,gtin:validGtin(identity?.gtin)||null,package_size:identity?.package_size||null,last_purchase_price:identity?.price??null,last_purchase_store:identity?.store||null }),
      );
    await refresh();
  }
  async function transfer(x) {
    if (!x.purchased || x.transferred) return;
    const existing = pantry.find(
      (p) => norm(p.name) === norm(x.name) && p.unit === x.unit,
    );
    const choices = allStorageNames();
    const defaultLocation = existing?.location || choices[0] || "Kjøkkenskap";
    const dialog = $("transferDialog");
    $("transferExpiry").value="";
    const select = $("transferDestination");
    const save = $("transferSave");
    const cancelButton = $("transferCancel");
    $("transferInfo").textContent = `${x.name} · ${x.quantity} ${x.unit}`;
    select.replaceChildren(new Option("Velg lagringssted", ""));
    (choices.length ? choices : [defaultLocation]).forEach(name => {
      const place = locations.find(l => l.name === name)?.place;
      select.add(new Option(name + (place ? ` (${place})` : ""), name));
    });
    select.value = choices.includes(defaultLocation) ? defaultLocation : "";
    save.disabled = !select.value;
    const total = Number(x.quantity);
    const splitToggle = $("transferSplit");
    const splitArea = $("transferSplitArea");
    const splitRows = $("transferSplitRows");
    const splitStatus = $("transferSplitStatus");
    const addRow = $("transferAddRow");
    splitToggle.checked = false;
    splitArea.hidden = true;
    splitRows.replaceChildren();
    function addSplitRow(location = "", quantity = "") {
      const row = document.createElement("div");
      row.className = "row";
      const locationSelect = document.createElement("select");
      locationSelect.setAttribute("aria-label", "Lagringssted for delmengde");
      locationSelect.add(new Option("Velg lagringssted", ""));
      (choices.length ? choices : [defaultLocation]).forEach(name => {
        const place = locations.find(l => l.name === name)?.place;
        locationSelect.add(new Option(name + (place ? ` (${place})` : ""), name));
      });
      locationSelect.value = location;
      const amount = document.createElement("input");
      amount.type = "number"; amount.min = "0"; amount.step = "any";
      amount.inputMode = "decimal"; amount.placeholder = `Antall (${x.unit})`;
      amount.setAttribute("aria-label", `Antall i ${x.unit}`); amount.value = quantity;
      const remove = btn("Fjern rad", () => {row.remove(); updateSplit();});
      locationSelect.addEventListener("change", updateSplit);
      amount.addEventListener("input", updateSplit);
      row.append(locationSelect, amount, remove); splitRows.append(row);
      updateSplit();
    }
    function allocations() {
      return [...splitRows.children].map(row => ({
        location: row.querySelector("select").value,
        quantity: Number(row.querySelector("input").value),
        raw: row.querySelector("input").value.trim()
      }));
    }
    function validAllocations() {
      const rows = allocations();
      if (!rows.length || !Number.isFinite(total) || total <= 0) return false;
      if (rows.some(r => !r.location || !r.raw || !Number.isFinite(r.quantity) || r.quantity <= 0)) return false;
      if (new Set(rows.map(r => r.location)).size !== rows.length) return false;
      if (x.unit === "stk" && rows.some(r => !Number.isInteger(r.quantity))) return false;
      return Math.abs(rows.reduce((sum,r) => sum + r.quantity,0) - total) < 0.000001;
    }
    function updateSplit() {
      if (!splitToggle.checked) {save.disabled = !select.value; return;}
      const rows = allocations();
      const used = rows.reduce((sum,r) => sum + (r.raw && Number.isFinite(r.quantity) ? r.quantity : 0),0);
      splitStatus.textContent = `${Number(used.toFixed(4))} av ${total} ${x.unit} fordelt. Velg ulike steder, og fordel hele mengden.`;
      save.disabled = !validAllocations();
    }
    splitToggle.onchange = () => {
      splitArea.hidden = !splitToggle.checked;
      if (splitToggle.checked && !splitRows.children.length) {
        addSplitRow(select.value || defaultLocation, String(total));
      }
      updateSplit();
    };
    addRow.onclick = () => addSplitRow();
    const chosen = await new Promise(resolve => {
      let finished = false;
      function finish(value) {
        if (finished) return;
        finished = true;
        dialog.removeEventListener("cancel", onCancel);
        cancelButton.removeEventListener("click", onCancel);
        save.removeEventListener("click", onSave);
        select.removeEventListener("change", onChange);
        dialog.close(); resolve(value);
      }
      function onCancel(event) { if(event) event.preventDefault(); finish(null); }
      function onSave() {
        if (splitToggle.checked) {
          if (validAllocations()) finish(allocations().map(({location,quantity}) => ({location,quantity})));
        } else if (select.value) finish([{location:select.value,quantity:total}]);
      }
      function onChange() { updateSplit(); }
      dialog.addEventListener("cancel", onCancel);
      cancelButton.addEventListener("click", onCancel);
      save.addEventListener("click", onSave);
      select.addEventListener("change", onChange);
      dialog.showModal();
    });
    if (!chosen) return;
    // Mark shopping item as transferred only after every stock write succeeded.
    for (const part of chosen) {
      await addStock(x.name, part.quantity, x.unit, part.location, safeImage(x.image_url), x.image_path || null, $("transferExpiry").value || null, x);
    }
    check(
      await db
        .from("shopping_items")
        .update({ transferred: true })
        .eq("id", x.id)
        .eq("family_id", family.id),
    );
    await refresh();
  }
  // Redigering av varer i den delte listen.
  async function editItem(x) {
    const name = prompt("Varenavn", x.name);
    if (name === null) return;
    if (!name.trim()) {
      msg("Varenavn kan ikke være tomt.");
      return;
    }
    const quantityText = prompt("Antall", String(x.quantity));
    if (quantityText === null) return;
    const quantity = Number(quantityText.replace(",", "."));
    if (!valid(quantity)) {
      msg("Ugyldig antall.");
      return;
    }
    const priceText = prompt(
      "Pris per enhet (tomt = ukjent)",
      x.price == null ? "" : String(x.price),
    );
    if (priceText === null) return;
    const price =
      priceText.trim() === "" ? null : Number(priceText.replace(",", "."));
    if (price !== null && (!Number.isFinite(price) || price < 0)) {
      msg("Ugyldig pris.");
      return;
    }
    const store = prompt("Butikk", x.store || "");
    if (store === null) return;
    check(
      await db
        .from("shopping_items")
        .update({ name: name.trim(), quantity, price, store: store.trim() })
        .eq("id", x.id)
        .eq("family_id", family.id),
    );
    await refresh();
    msg("✅ Varen er oppdatert.");
  }
  // v40.2.4: Legg lagervare på handlelisten, uten å endre lager før kjøpet er lagret.
  async function buyAgain(x) {
    const raw = prompt("Hvor mange " + (x.unit || "stk") + " vil du kjøpe av «" + x.name + "»?", "1");
    if (raw === null) return;
    const amount = Number(raw.replace(",", "."));
    if (!Number.isFinite(amount) || amount <= 0 || amount > 9999) { msg("Ugyldig antall."); return; }
    const known=registeredProduct(x);
      const code=validGtin(x.gtin)||validGtin(known?.gtin);
      const packageSize=x.package_size||known?.package_size||null;
      const existing = shopping.find(y => !y.purchased && y.unit === x.unit &&
        (code && validGtin(y.gtin) ? validGtin(y.gtin)===code : norm(y.name)===norm(x.name)));
    let merge = false;
    if (existing) {
      merge = confirm("Varen står allerede på handlelisten.\nOK = øk antallet på eksisterende vare.\nAvbryt = legg inn egen linje.");
    }
    const mode = prompt("Hva skal skje med lageret?\n1 = Bare handleliste\n2 = Brukt opp: reduser lager med 1\n3 = Kastet: reduser lager med 1", "1");
    if (mode === null) return;
    if (!["1","2","3"].includes(mode.trim())) { msg("Velg 1, 2 eller 3."); return; }
    if (merge) {
      const patch={quantity:Number(existing.quantity)+amount};
        if(code&&!existing.gtin){patch.gtin=code;patch.package_size=packageSize;}
        check(await db.from("shopping_items").update(patch).eq("id",existing.id).eq("family_id",family.id));
    } else {
      const row={family_id:family.id,name:x.name,quantity:amount,unit:x.unit||"stk",store:"",price:null,added_by:user.id,image_url:x.image_url||null,image_path:x.image_path||null};
      // Pantry kan ha EAN i eldre eller nyere skjema; shopping_items bruker product_ean.
      if(code){row.gtin=code;row.product_ean=code;row.package_size=packageSize;}
      check(await db.from("shopping_items").insert(row));
    }
    if (mode.trim() !== "1") {
      const remaining=Math.max(0,Number(x.quantity)-1);
      try {
        check(await db.from("pantry_items").update({quantity:remaining,updated_at:new Date().toISOString()}).eq("id",x.id).eq("family_id",family.id));
      } catch(e) {
        await refresh();
        msg("Varen er lagt til handlelisten, men lageret ble ikke oppdatert: " + e.message);
        return;
      }
    }
    await refresh();
    msg("✅ «"+x.name+"» er lagt til handlelisten." + (code?' GTIN: '+code+'.':' GTIN mangler, produkt må godkjennes.') + (mode.trim()==="3" ? " Lageret er redusert (kastet)." : ""));
      if(code){try{await priceEntireShoppingList();}catch(e){msg('Varen er lagt til, men prissøket feilet: '+e.message);}}
      else msg('✅ Varen er lagt til uten bekreftet GTIN. Bruk Finn pris for å identifisere produktet.');
  }
  async function correctStock(x) {
    const answer = prompt(
      "Faktisk beholdning av " + x.name + " (" + x.unit + ")",
      String(x.quantity),
    );
    if (answer === null) return;
    const quantity = Number(answer.replace(",", "."));
    if (!Number.isFinite(quantity) || quantity < 0 || quantity > 9999) {
      msg("Ugyldig beholdning.");
      return;
    }
    check(
      await db
        .from("pantry_items")
        .update({ quantity, updated_at: new Date().toISOString() })
        .eq("id", x.id)
        .eq("family_id", family.id),
    );
    await refresh();
    msg("✅ Faktisk beholdning er oppdatert.");
  }
    // Sletting med bekreftelse og tidsbegrenset angre.
    let pendingDelete = null;
    function clearUndo() {
      if (pendingDelete?.timer) clearTimeout(pendingDelete.timer);
      pendingDelete = null;
      const area = $("stockUndo");
      if (area) { area.replaceChildren(); area.hidden = true; }
    }
    async function deleteStock(x) {
      if (!window.confirm("Slette «" + x.name + "» fra matlageret?\n\n" +
        "Beholdning: " + x.quantity + " " + x.unit + "\nPlassering: " + x.location +
        "\n\nVaren fjernes helt fra matlageret. Handlelisten påvirkes ikke.\nDu kan angre i 30 sekunder.")) return;
      clearUndo();
      // Ta vare på alle felt, men la databasen generere eventuell identitet ved gjenoppretting.
      const backup = { ...x };
      check(await db.from("pantry_items").delete().eq("id", x.id).eq("family_id", family.id));
      await refresh();
      const area = $("stockUndo");
      if (!area) return;
      const info = document.createElement("span");
      info.textContent = "🗑️ «" + x.name + "» er slettet. ";
      const undo = btn("↩️ Angre sletting (30 sek)", () => run(async () => {
        if (!pendingDelete || pendingDelete.id !== x.id) return;
        const row = { ...backup };
        // Bruk samme ID for å gjenopprette nøyaktig den slettede raden.
        check(await db.from("pantry_items").insert(row));
        clearUndo();
        await refresh();
        msg("✅ Varen er gjenopprettet i matlageret.");
      }));
      area.hidden = false;
      area.append(info, undo);
      pendingDelete = { id: x.id, timer: setTimeout(clearUndo, 30000) };
    }
  async function moveStock(item) {
    const choices = [...new Set([...locations.map(l => l.name), ...pantry.map(p => p.location),
      ...freezerPackages.map(p => p.location)].filter(Boolean))]
      .filter(name => name !== item.location).sort((a,b) => a.localeCompare(b, "nb"));
    const dialog = $("moveDialog"), select = $("moveDestination"), info = $("moveInfo");
    select.replaceChildren(new Option("Velg oppbevaringssted", ""));
    choices.forEach(name => {
      const place = locations.find(l => l.name === name)?.place;
      select.add(new Option(name + (place ? ` (${place})` : ""), name));
    });
    info.textContent = `${item.name} (${item.quantity} ${item.unit}) fra ${item.location || "ukjent sted"}`;
    $("moveSave").disabled = true;
    dialog.showModal();
    const destination = await new Promise(resolve => {
      const cancel = () => finish(null);
      const choose = () => finish(select.value || null);
      const change = () => { $("moveSave").disabled = !select.value; };
      function finish(value) {
        dialog.removeEventListener("cancel", cancel);
        $("moveCancel").removeEventListener("click", cancel);
        $("moveSave").removeEventListener("click", choose);
        select.removeEventListener("change", change);
        dialog.close(); resolve(value);
      }
      dialog.addEventListener("cancel", cancel);
      $("moveCancel").addEventListener("click", cancel);
      $("moveSave").addEventListener("click", choose);
      select.addEventListener("change", change);
    });
    if (!destination) return;
    if (!confirm(`Flytte hele ${item.name} (${item.quantity} ${item.unit}) til ${destination}?`)) return;
    check(await db.from("pantry_items").update({location: destination, updated_at: new Date().toISOString()})
      .eq("id", item.id).eq("family_id", family.id));
    await refresh();
    msg(`✅ ${item.name} er flyttet til ${destination}.`);
  }

  let freezerPackages = [];
  async function loadPackages() {
    const result = await db.from("freezer_packages").select("*").eq("family_id",family.id).order("frozen_on",{ascending:false});
    if (result.error) { freezerPackages = []; const box=$("packageStatus"); if(box) box.textContent="Pakker kan ikke hentes. Kontroller SQL og Data API: " + result.error.message; return; }
    freezerPackages = result.data || [];
    const box=$("packageStatus"); if(box) box.textContent="";
    renderPackages();
    renderAllStock();
  }
  function expiryDays(date) {
    if (!date) return null;
    const day = new Date(date + "T00:00:00");
    const now = new Date();now.setHours(0,0,0,0);
    return Math.round((day-now)/86400000);
  }
  function expiryLabel(date) {
    const days=expiryDays(date);
    if(days===null)return "";
    if(days<0)return `🔴 Utløpt for ${-days} dager siden`;
    if(days===0)return "🔴 Går ut i dag";
    if(days<=7)return `🟠 Går ut om ${days} dager`;
    return `📅 Holdbar til ${date.split("-").reverse().join(".")}`;
  }
  function expiryControls(x) {
    const wrap=document.createElement("span");
    const dialog=document.createElement("dialog");
    dialog.style.cssText="border:0;border-radius:14px;padding:20px;max-width:90vw;box-shadow:0 8px 32px #0004";
    const title=document.createElement("h3");title.textContent="📅 Holdbarhetsdato: " + x.name;
    const label=document.createElement("label");label.textContent="Velg dato";
    const input=document.createElement("input");input.type="date";input.value=x.expiry_date||"";
    const actions=document.createElement("div");actions.className="actions";
    const close=()=>{dialog.close();dialog.remove();};
    actions.append(btn("Avbryt",close),btn("Fjern dato",()=>{input.value="";}),btn("Lagre",()=>run(async()=>{
      check(await db.from("pantry_items").update({expiry_date:input.value||null,updated_at:new Date().toISOString()}).eq("id",x.id).eq("family_id",family.id));
      close();await refresh();
    })));
    dialog.append(title,label,input,actions);
    dialog.addEventListener("close",()=>dialog.remove());
    wrap.append(btn("📅 Endre dato",()=>{document.body.append(dialog);dialog.showModal();}));
    return wrap;
  }
  function allStorageNames() {
    return [...new Set([...locations.map(x=>x.name),...pantry.map(x=>x.location),...freezerPackages.map(x=>x.location),"Fryser 1","Fryser 2","Fryser 3"].filter(Boolean))].sort((a,b)=>a.localeCompare(b,"nb"));
  }
  function fillStorageSelect(id,label) {
    const sel=$(id), old=sel.value, names=allStorageNames();
    sel.replaceChildren(new Option(label,""));
    names.forEach(name=>sel.add(new Option(name,name)));
    sel.value=names.includes(old)?old:"";
  }
  function renderAllStock() {
    const box = $("allStockResults"); if (!box) return;
    const search = norm($("allStockSearch").value);
    const selectedLocation = $("allStockLocation").value;
    const selectedType = $("allStockType").value;
    const select = $("allStockLocation");
    fillStorageSelect("allStockLocation","Alle lagringssteder");
    const entries = [
      ...pantry.map(x => ({type:"pantry", item:x, amount:`${x.quantity} ${x.unit}`, label:"Lagervare"})),
      ...freezerPackages.map(x => ({type:"package", item:x, amount:`${Number(x.weight_kg).toLocaleString("nb-NO")} kg`, label:"Enkeltpakke"}))
    ].filter(e => (!selectedType || e.type === selectedType) &&
      (!select.value || e.item.location === select.value) &&
      norm([e.item.name,e.item.location,locations.find(l => l.name === e.item.location)?.place || ""].join(" ")).includes(search));
    box.replaceChildren();
    $("allStockSummary").textContent = `${entries.length} treff (${entries.filter(e => e.type === "pantry").length} lagervarer, ${entries.filter(e => e.type === "package").length} enkeltpakker)`;
    entries.forEach(e => {
      const row = document.createElement("div"); row.className = "row";
      const title = document.createElement("strong"); title.textContent = `${e.item.name} · ${e.amount}`;
      const sub = document.createElement("div"); sub.className = "muted";
      sub.textContent = `${e.label} · ${e.item.location || "Ukjent plassering"}`;
      const jump = btn("Vis i lagerlisten", () => {
        if (e.type === "pantry") {
          $("search").value = e.item.name;
          $("freezerFilter").value = "";
          if ($("stockCategory")) $("stockCategory").value = "";
          render();
          $("stockItems").scrollIntoView({behavior:"smooth",block:"start"});
        } else {
          $("packageSearch").value = e.item.name;
          $("packageFilter").value = "";
          renderPackages();
          $("packageList").scrollIntoView({behavior:"smooth",block:"start"});
        }
      });
      row.append(title,sub,jump); box.append(row);
      showPhoto(row,e.item).catch(console.warn);
    });
    if (!entries.length) box.textContent = "Ingen varer funnet.";
  }
  ["allStockSearch","allStockLocation","allStockType"].forEach(id => {
    $(id)?.addEventListener(id === "allStockSearch" ? "input" : "change",renderAllStock);
  });
  $("allStockClear")?.addEventListener("click", () => {
    $("allStockSearch").value = "";
    $("allStockLocation").value = "";
    $("allStockType").value = "";
    renderAllStock();
  });
  function renderPackages() {
    const box=$("packageList"); if(!box)return;
    box.replaceChildren();
    const q=norm($("packageSearch").value);
    const place=$("packageFilter").value;
    const all=allStorageNames();
    const filter=$("packageFilter"), old=filter.value;
    filter.replaceChildren(new Option("Alle steder",""));all.sort().forEach(x=>filter.add(new Option(x,x)));filter.value=old;
    const matches=freezerPackages.filter(x=>(!place||x.location===place)&&norm(x.name+" "+x.location).includes(q));
    const total=matches.reduce((sum,x)=>sum+Number(x.weight_kg),0);
    $("packageTotal").textContent=`${matches.length} pakker, totalt ${total.toLocaleString("nb-NO",{maximumFractionDigits:3})} kg`;
    matches.forEach(x=>{
      const row=document.createElement("div");row.className="row";
      const label=document.createElement("strong");label.textContent=`${x.name} · ${Number(x.weight_kg).toLocaleString("nb-NO")} kg`;
      const sub=document.createElement("div");sub.className="muted";sub.textContent=`${x.location} · Innfryst: ${x.frozen_on}`;
      const del=btn("🗑️ Slett pakke",()=>run(async()=>{
        if(!confirm(`Slette pakken ${x.name} (${x.weight_kg} kg) fra ${x.location}?`))return;
        check(await db.from("freezer_packages").delete().eq("id",x.id).eq("family_id",family.id));await loadPackages();
      }));row.append(label,sub,del,photoControls("freezer_packages",x));box.append(row);
      showPhoto(row,x).catch(console.warn);
    });
    if(!matches.length)box.textContent="Ingen pakker funnet.";
  }
  $("packageAdd").addEventListener("click",()=>run(async()=>{
    const name=$("packageName").value.trim();
    const weight=Number($("packageWeight").value.replace(",","."));
    const date=$("packageDate").value, location=$("packageLocation").value;
    if(!name||name.length>150||!Number.isFinite(weight)||weight<=0||weight>10000||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!location){msg("Fyll inn navn, positiv vekt, dato og plassering.");return;}
    const path=await uploadPhoto($("packagePhoto").files?.[0]);
    try {check(await db.from("freezer_packages").insert({family_id:family.id,name,weight_kg:weight,frozen_on:date,location,image_path:path}));}
    catch(e) {if(path)await db.storage.from("family-images").remove([path]);throw e;}
    $("packagePhoto").value="";
    $("packageName").value="";$("packageWeight").value="";
    await loadPackages();msg("✅ Enkeltpakken er registrert.");
  }));
  ["packageSearch","packageFilter"].forEach(id=>$(id).addEventListener(id==="packageSearch"?"input":"change",renderPackages));
  function refreshPackageLocations(){
    const sel=$("packageLocation"),old=sel.value;
    sel.replaceChildren(new Option("Velg plassering",""));
    allStorageNames().forEach(x=>sel.add(new Option(x,x)));
    sel.value=allStorageNames().includes(old)?old:"";
  }
  // v40.2: Visningsmodus endrer aldri shopping_items eller avkryssinger.
  function renderTripSummary(rows) {
    const mode=$('tripMode')?.value || 'normal';
    const selected=$('tripStore')?.value || '';
    const storeChoice=$('tripStore');
    if(storeChoice){
      const old=storeChoice.value;
      const stores=[...new Set([...shopping.map(x=>x.store), 'REMA 1000','KIWI','Extra','MENY','Coop'].filter(Boolean))].sort();
      storeChoice.replaceChildren(new Option('Velg butikk',''));
      stores.forEach(name=>storeChoice.add(new Option(name,name)));
      storeChoice.value=stores.includes(old)?old:'';
      storeChoice.hidden=mode!=='single';
      $('tripStoreLabel').hidden=mode!=='single';
    }
    const note=$('tripSummary');if(!note)return;
    note.replaceChildren();
    if(mode==='normal'){note.hidden=true;return;}
    note.hidden=false;
    const active=rows.filter(x=>!x.purchased);
    const priced=active.filter(x=>shoppingLineTotal(x)!=null && x.store);
    const total=arr=>arr.reduce((v,x)=>v+(shoppingLineTotal(x)??0),0);
    const line=document.createElement('p');
    if(mode==='group'){
      line.textContent='Fordelt etter registrert butikk. '+priced.length+' av '+active.length+' gjenstående varelinjer har pris og butikk. Registrert delsum: '+kr(total(priced))+'.';
    }else if(!selected){line.textContent='Velg en butikk. Alle varer vises samlet, men priser fra andre butikker brukes ikke.';}
    else{
      const known=priced.filter(x=>x.store===selected);
      line.textContent='Alt i '+selected+': '+known.length+' av '+active.length+' gjenstående varelinjer har bekreftet pris i valgt butikk. Kjent delsum: '+kr(total(known))+'.';
      if(known.length!==active.length)line.textContent+=' Totalpris og merkostnad kan ikke beregnes før alle varer har pris i denne butikken.';
    }
    note.append(line);
    const caution=document.createElement('small');caution.textContent='Prisene er registrerte varepriser, ikke garanterte dagspriser. Bytt visning uten å endre varer eller kjøpt-status.';
    note.append(caution);
  }
  ['tripMode','tripStore'].forEach(id=>$(id)?.addEventListener('change',render));
  function render() {
    const list = $("items");
    list.replaceChildren();
    const storeFilter = $("shopStoreFilter")?.value || "";
    const visibleShopping = shopping.filter(
      (x) => !storeFilter || (x.store || "") === storeFilter,
    );
    const tripMode=$('tripMode')?.value || 'normal';
    const groupNodes=new Map();
    visibleShopping.forEach((x) => {
      const row = document.createElement("div");
      row.className = "row";
      const title = document.createElement("strong");
      title.textContent = x.name + " · " + x.quantity + " " + x.unit;
      const heart=document.createElement('button');heart.type='button';
      heart.textContent=productFavorite(x)?'❤️':'♡';heart.title=productFavorite(x)?'Fjern favoritt':'Legg til favoritt';
      heart.setAttribute('aria-label',heart.title);
      heart.style.cssText='border:0;background:transparent;padding:0 6px 0 0;font-size:19px;cursor:pointer';
      heart.addEventListener('click',()=>run(()=>toggleProductFavorite(x)));
      row.append(heart);
      const sub = document.createElement("div");
      sub.className = "muted";
      sub.textContent =
        person(x.added_by) +
        " · " +
        (x.store || "Butikk ikke valgt") +
        (x.price == null
          ? ""
          : " · " + (shoppingLineTotal(x)==null?'Sum ukjent (sjekk pakning)':kr(shoppingLineTotal(x)))) +
        (x.transferred ? " · På lager" : "");
      const suggested=priceStatusFor(x);
      if(suggested && !x.purchased){
        const badge=document.createElement('div');badge.className='muted';
        badge.style.cssText='margin-top:5px;padding:7px;border-radius:7px;border:1px solid #a4c6b1;line-height:1.5;color:inherit';
        badge.textContent=suggested.cost!==null
          ? '🟢 Prisforslag: '+kr(suggested.best.price)+' per pakke · '+suggested.best.store+' (laveste funnet blant '+suggested.stores.size+' butikker) · hentet '+lastPriceReport.date.toLocaleString('nb-NO')+' · ikke godkjent butikkvalg'
          : '🔴 Ingen sikker sammenlignbar pris. Velg Finn pris for manuell kontroll.';
        sub.append(document.createElement('br'),badge);
      }
      if(x.gtin){const idNote=document.createElement('small');idNote.textContent='GTIN: '+x.gtin+' · Pakning: '+packageLabel(x);sub.append(document.createElement('br'),idNote);}
      const actions = document.createElement("div");
      actions.className = "actions";
      const label = document.createElement("label");
      label.style.margin = "0";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.style.width = "auto";
      cb.checked = x.purchased;
      cb.disabled = x.transferred;
      cb.addEventListener("change", () =>
        run(async () => {
          check(
            await db
              .from("shopping_items")
              .update({ purchased: cb.checked })
              .eq("id", x.id)
              .eq("family_id", family.id),
          );
          await refresh();
        }),
      );
      label.append(cb, document.createTextNode(" Kjøpt"));
      row.classList.add("shopping-compact-row");
      if (x.purchased) row.classList.add("shopping-is-purchased");
      label.classList.add("shopping-bought-toggle");
      actions.classList.add("shopping-quick-actions");
      actions.append(label);
      if(suggested && suggested.cost!==null && suggested.best && !x.purchased && !x.transferred){
        actions.append(btn('✅ Bruk pris og butikk',()=>run(async()=>{
          const current=shopping.find(v=>String(v.id)===String(x.id));
          if(!current){msg('Varen finnes ikke lenger på handlelisten. Oppdater prissøket.');return;}
          const choice=priceStatusFor(current);
          if(!choice || choice.cost===null || !choice.best || !choice.best.product ||
             !compatiblePrice(current,choice.best.product) || choice.best.product.matchScore<2){
            msg('Prisforslaget kan ikke bekreftes mot samme GTIN og pakning. Søk på nytt.');return;
          }
          const offer=choice.best;
          const pkg=choice.best.product;
          const size=pkg.size||current.package_size||'Ukjent';
          const message='Godkjenne pris og butikk?\n\n'+current.name+
            '\nGTIN: '+(current.gtin||'mangler')+'\nPakning: '+size+
            '\nButikk: '+offer.store+'\nPris per pakke: '+kr(offer.price)+
            '\nHentet: '+lastPriceReport.date.toLocaleString('nb-NO')+
            '\n\nPrisforslaget er ikke bekreftet dagspris. Tilbudsstatus og gyldighet er ikke verifisert. Kontroller pakningen og butikkprisen.';
          if(!confirm(message))return;
          check(await db.from('shopping_items').update({price:offer.price,store:offer.store,price_basis:'package'})
            .eq('id',current.id).eq('family_id',family.id));
          await refresh();
          msg('✅ Pris og butikk lagret for '+current.name+'. Produktbilde og GTIN er beholdt.');
        })));
      }
      if (x.purchased && !x.transferred)
        actions.append(btn("📦 Legg på lager", () => run(() => transfer(x))));
      const removeButton = btn("🗑️ Fjern", () =>
        run(async () => {
          check(await db.from("shopping_items").delete().eq("id", x.id).eq("family_id", family.id));
          await refresh();
        })
      );
      const priceArea=document.createElement('div');priceArea.className='notice';priceArea.hidden=true;
      actions.append(btn('🔎 Finn pris',()=>run(()=>suggestShoppingPrice(x,priceArea))));
        actions.append(btn(watched(x)?'🔔 Følges':'🔔 Følg tilbud',()=>run(()=>toggleOfferWatch(x))));
      const more = document.createElement("details");
      more.className = "shopping-more";
      const moreSummary = document.createElement("summary");
      moreSummary.textContent = "⋯ Mer";
      moreSummary.setAttribute("aria-label", "Flere valg for " + x.name);
      more.append(moreSummary);
      const extras = document.createElement("div");
      extras.className = "actions shopping-extra-actions";
      extras.append(btn("✏️ Rediger", () => run(() => editItem(x))), removeButton);
        extras.append(btn('📋 Lagre i liste',()=>run(()=>saveShoppingToLists(x))));
      extras.append(shoppingPhotoControls(x));
      more.append(extras);
      more.addEventListener("toggle", () => {
        if (more.open) list.querySelectorAll(".shopping-more").forEach(other => {
          if (other !== more) other.open = false;
        });
      });
      actions.append(more);
      if (x.image_path || x.image_url) { imageFor(x).then(url=>{if(url){row.prepend(imageNode(url,x.name));row.style.display="flow-root";}}); }
        row.append(title, sub, actions, priceArea);
        if(tripMode==='group'){
          const store=x.store || 'Butikk ikke valgt';
          if(!groupNodes.has(store)){
            const section=document.createElement('section');section.className='card';
            section.style.marginBottom='12px';
            const heading=document.createElement('h4');heading.textContent='🏪 '+store;
            section.append(heading);list.append(section);groupNodes.set(store,section);
          }
          groupNodes.get(store).append(row);
        }else list.append(row);
    });
    if (!visibleShopping.length)
      list.textContent = "Ingen varer for valgt butikk.";
    renderTripSummary(visibleShopping);
    const storeSelect = $("shopStoreFilter");
    if (storeSelect) {
      const chosen = storeSelect.value;
      storeSelect.replaceChildren(new Option("Alle butikker", ""));
      // Always show common stores, plus any custom or previously used store.
      const commonStores = ["Bunnpris", "Coop Extra", "Coop Obs", "Coop Prix", "Europris", "Joker", "KIWI", "MENY", "REMA 1000", "SPAR"];
      const stores = new Map();
      for (const name of [...commonStores, ...shopping.map((x) => x.store).filter(Boolean)]) {
        const key = String(name).trim().toLocaleLowerCase('nb-NO');
        if (key && !stores.has(key)) stores.set(key, String(name).trim());
      }
      [...stores.values()].sort((a,b) => a.localeCompare(b,'nb-NO'))
        .forEach((v) => storeSelect.add(new Option(v, v)));
      storeSelect.value = [...storeSelect.options].some(
        (o) => o.value === chosen,
      )
        ? chosen
        : "";
    }
    const remaining = shopping.filter((x) => !x.purchased);
    $("count").textContent = remaining.length + " varelinjer gjenstår";
    $("total").textContent = (remaining.some(x=>x.price!=null && shoppingLineTotal(x)==null)?'Kjent delsum: ':'') + kr(
      remaining.reduce(
        (s, x) =>
          s + (shoppingLineTotal(x) ?? 0),
        0,
      ),
    );
    const manager = $("locationManager");
    if (manager) {
      manager.replaceChildren();
      const legacyNames = [...new Set([...pantry.map(x => x.location), ...freezerPackages.map(x => x.location),
        "Fryser 1", "Fryser 2", "Fryser 3"].filter(Boolean))]
        .filter(name => !locations.some(loc => loc.name === name)).sort();
      legacyNames.forEach(name => {
        const row = document.createElement("div"); row.className = "row";
        const label = document.createElement("strong"); label.textContent = name + " (standardvalg)";
        const actions = document.createElement("div"); actions.className = "actions";
        actions.append(btn("✏️ Endre navn", () => run(() => renameLegacyLocation(name))));
        row.append(label, actions); manager.append(row);
      });
      const count = $("locationCount");
      if (count) count.textContent = String(legacyNames.length + locations.length);
      locations.forEach(loc => {
        const row = document.createElement("div"); row.className="row";
        const label = document.createElement("strong");
        label.textContent = loc.name + (loc.place ? " · " + loc.place : "") + " (" + loc.kind + ")";
        row.append(label);
        const actions = document.createElement("div"); actions.className="actions";
        actions.append(btn("✏️ Endre",()=>run(()=>editLocation(loc))));
        actions.append(btn("🗑️ Slett",()=>run(()=>deleteLocation(loc))));
        row.append(actions); manager.append(row);
      });
    }
    const sl = $("stockItems");
    const warning=$("expiryWarning");
    if(warning){const urgent=pantry.filter(x=>x.expiry_date&&expiryDays(x.expiry_date)<=7).sort((a,b)=>a.expiry_date.localeCompare(b.expiry_date));
      warning.replaceChildren();
      if(urgent.length){const title=document.createElement("strong");title.textContent=`⏰ ${urgent.length} varelinjer utløpt eller innen 7 dager`;warning.append(title);
        urgent.slice(0,8).forEach(x=>{const line=document.createElement("div");line.textContent=`${x.name} (${x.location}): ${expiryLabel(x.expiry_date)}`;warning.append(line);});
      }else warning.textContent="✅ Ingen registrerte varer med utløp innen 7 dager.";
    }
    sl.replaceChildren();
    const selectedLocation = $("freezerFilter")?.value || "";
    const locationSelect = $("freezerFilter");
    if (locationSelect) {
      fillStorageSelect("freezerFilter","Alle oppbevaringssteder");
    }
    const categoryOf = (name) => {
      const n = norm(name || "");
      if (/hjort|elg|rein|storfe|svin|kylling|kjøtt|kjott|pølse|polse|biff|steik|deig|ribbe/.test(n)) return "Kjøtt";
      if (/fisk|laks|ørret|orret|torsk|sei|makrell|reke|krabbe/.test(n)) return "Fisk";
      if (/gulrot|potet|brokkoli|løk|lok|grønnsak|gronnsak|erter|salat/.test(n)) return "Grønnsaker";
      if (/brød|brod|rundstykke|bolle|bakst|kake/.test(n)) return "Bakervarer";
      if (/ris|pasta|mel|sukker|kaffe|hermetikk|havre/.test(n)) return "Tørrvarer";
      return "Annet";
    };
    const selectedCategory = $("stockCategory")?.value || "";
    const matching = pantry.filter((x) =>
      ((v=>{const d=expiryDays(x.expiry_date);return v==="all"||(v==="soon"&&d!==null&&d>=0&&d<=7)||(v==="expired"&&d!==null&&d<0)||(v==="undated"&&d===null);})($("expiryFilter")?.value||"all")) &&
      (!selectedCategory || categoryOf(x.name) === selectedCategory) &&
      (!selectedLocation || x.location === selectedLocation) &&
      norm([x.name, x.location, locations.find(l => l.name === x.location)?.place || ""].join(" ")).includes(norm($("search").value))
    );
    const summary = $("stockSummary");
    if (summary) {
      const totals = new Map();
      matching.forEach(x => {
        const unit = String(x.unit || "stk").trim().toLowerCase();
        const qty = Number(x.quantity);
        if (Number.isFinite(qty)) totals.set(unit, (totals.get(unit) || 0) + qty);
      });
      const amounts = [...totals].map(([unit, qty]) => `${Number(qty.toFixed(2))} ${unit}`).join(" · ");
      summary.textContent = `${matching.length} varelinjer av ${pantry.length} · ${new Set(matching.map(x => norm(x.name))).size} varetyper · ${new Set(matching.map(x => x.location).filter(Boolean)).size} lagringssteder${amounts ? " · " + amounts : ""}`;
    }
    const reset = $("stockReset");
    if (reset) reset.hidden = !($("search").value || selectedLocation || selectedCategory);
    matching.forEach((x) => {
      const row = document.createElement("div");
      row.className = "row";
      const t = document.createElement("strong");
      t.textContent = x.name + " · " + x.quantity + " " + x.unit;
      const sub = document.createElement("div");
      sub.className = "muted";
      sub.textContent = x.location + (x.expiry_date ? " · " + expiryLabel(x.expiry_date) : "");
      const actions = document.createElement("div");
      actions.className = "actions";
      [-1, 1].forEach((delta) =>
        actions.append(
          btn(delta < 0 ? "−" : "+", () =>
            run(async () => {
              check(
                await db
                  .from("pantry_items")
                  .update({
                    quantity: Math.max(0, Number(x.quantity) + delta),
                    updated_at: new Date().toISOString(),
                  })
                  .eq("id", x.id)
                  .eq("family_id", family.id),
              );
              await refresh();
            }),
          ),
        ),
      );
      actions.classList.add("stock-quick-actions");
      actions.append(btn("🛒 Kjøp igjen", () => run(() => buyAgain(x))));
        actions.append(btn(watched(x)?"🔔 Følges":"🔔 Følg tilbud",()=>run(()=>toggleOfferWatch(x))));
      const more = document.createElement("details");
      more.className = "stock-more";
      const moreLabel = document.createElement("summary");
      moreLabel.textContent = "⋯ Mer";
      moreLabel.setAttribute("aria-label", "Flere valg for " + x.name);
      more.append(moreLabel);
      const extra = document.createElement("div");
      extra.className = "actions stock-extra-actions";
      extra.append(
        btn("📦 Flytt", () => run(() => moveStock(x))),
        btn("📋 Faktisk antall", () => run(() => correctStock(x))),
        btn("🗑️ Slett vare", () => run(() => deleteStock(x)))
      );
      extra.append(expiryControls(x));
      extra.append(photoControls("pantry_items",x));
      more.append(extra);
      more.addEventListener("toggle", () => {
        if (more.open) sl.querySelectorAll(".stock-more").forEach(other => {
          if (other !== more) other.open = false;
        });
      });
      actions.append(more);
      row.classList.add("stock-compact-row");
      row.append(t, sub, actions);
      sl.append(row);
      showPhoto(row,x).catch(console.warn);
    });
    if (!sl.children.length) sl.textContent = "Ingen varer funnet.";
    renderAllStock();
    const ol = $("offers");
    ol.replaceChildren();
    const q = norm($("offerSearch").value);
    offers
      .filter((x) => norm(x.product_name + " " + (x.brand || "")).includes(q))
      .forEach((x) => {
        const row = document.createElement("div");
        row.className = "row";
        const title = document.createElement("strong");
        title.textContent =
          x.product_name +
          " " +
          (x.brand || "") +
          " · " +
          (x.package_size || "Ukjent størrelse");
        const detail = document.createElement("div");
        detail.className = "muted";
        detail.textContent =
          x.store +
          " · " +
          kr(Number(x.offer_price)) +
          " · til " +
          x.valid_until;
        row.append(title, detail);
        if (x.source_url && /^https:\/\//i.test(x.source_url)) {
          const link = document.createElement("a");
          link.href = x.source_url;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = "Se kilde";
          row.append(link);
        }
        row.append(
          btn("Fjern tilbud", () =>
            run(async () => {
              check(
                await db
                  .from("product_offers")
                  .delete()
                  .eq("id", x.id)
                  .eq("family_id", family.id),
              );
              await refresh();
            }),
          ),
        );
        ol.append(row);
      });
    if (!ol.children.length)
      ol.textContent = "Ingen registrerte tilbud funnet.";
    showBestOffer();
  }
  document.querySelectorAll("[data-tab]").forEach((b) =>
    b.addEventListener("click", () => {
      document
        .querySelectorAll("[data-tab]")
        .forEach((z) => z.classList.toggle("active", z === b));
      ["shop", "stock", "deals"].forEach(
        (t) => ($(t).hidden = t !== b.dataset.tab),
      );
    }),
  );
  $("signIn").addEventListener("click", () =>
    run(async () => {
      const email = $("email").value.trim(),
        password = $("password").value;
      if (!email || !password) {
        $("loginMsg").textContent = "Fyll ut e-post og passord.";
        return;
      }
      const result = await db.auth.signInWithPassword({ email, password });
      if (result.error) {
        $("loginMsg").textContent = result.error.message;
        return;
      }
      $("password").value = "";
      await enter(result.data.user);
    }),
  );
  $("signOut").addEventListener("click", () =>
    run(async () => {
      check(await db.auth.signOut());
      user = null;
      family = null;
      setVisible(false);
      msg("Logget ut.");
    }),
  );
  for (const [id,capture] of [["shopCamera",true],["shopGallery",false]]) {
    const input=$(id);
    input.addEventListener("change",()=>{if(input.files?.[0]){shoppingPhotoFile=input.files[0];$("shopPhotoStatus").textContent=shoppingPhotoFile.name;}input.value="";});
  }
  $("shopTakePhoto").addEventListener("click",()=>$("shopCamera").click());
  $("shopChoosePhoto").addEventListener("click",()=>$("shopGallery").click());
  $("shopClearPhoto").addEventListener("click",()=>{shoppingPhotoFile=null;$("shopPhotoStatus").textContent="Ingen bilde valgt";});
  $("add").addEventListener("click", () =>
    run(async () => {
      const name = $("name").value.trim(),
        qty = Number($("qty").value),
        unit = $("unit").value,
        raw = $("price").value,
        price = raw === "" ? null : Number(raw),
        notice = $("warning");
      notice.replaceChildren();
      if (
        !name ||
        !valid(qty) ||
        (price !== null && (!Number.isFinite(price) || price < 0))
      ) {
        notice.textContent = "Oppgi vare, gyldig antall og pris.";
        return;
      }
      const chosen = selectedProduct && norm(selectedProduct.name) === norm(name) ? selectedProduct : null;
      const possible = similarStock(name, unit);
      const have = stockOf(name, unit),
        listed = shopping
          .filter(
            (x) =>
              !x.purchased && norm(x.name) === norm(name) && x.unit === unit,
          )
          .reduce((s, x) => s + Number(x.quantity), 0),
        need = Math.max(0, qty - have - listed);
      const save = async (amount) => {
        if (amount <= 0) {
          notice.textContent = "✅ Dere har allerede nok.";
          return;
        }
        const photoPath = shoppingPhotoFile ? await uploadPhoto(shoppingPhotoFile) : null;
        try { check(
          await db.from("shopping_items").insert({
            family_id: family.id,
            name,
            quantity: amount,
            unit,
            store: $("store").value,
            price,
            added_by: user.id,
            image_url: chosen?.image_url || null,
            image_path: photoPath,
            product_ean: chosen?.ean || null,
            gtin: chosen?.gtin || null,
            ...(chosen?.gtin ? {package_size:chosen.package_size,price_basis:'package'} : {}),
          }),
        ); } catch(e) {if(photoPath)await db.storage.from("family-images").remove([photoPath]);throw e;}
        shoppingPhotoFile=null;
        $("shopPhotoStatus").textContent="Ingen bilde valgt";
        $("name").value = "";
        selectedProduct = null;
        $("price").value = "";
        notice.replaceChildren();
        await refresh();
      };
      if (have || listed || possible.length) {
        const box = document.createElement("div");
        box.className = "notice";
        const text = document.createElement("p");
        text.textContent =
          "⚠️ Hjemme: " +
          have +
          " " +
          unit +
          ". På listen: " +
          listed +
          " " +
          unit +
          ". Ønsket: " +
          qty +
          ". Forslag: kjøp " +
          need +
          ".";
        if (possible.length) {
          const maybe = document.createElement("p");
          maybe.textContent = "⚠️ Mulig tilsvarende vare hjemme: " + possible.map(x =>
            x.name + " (" + x.quantity + " " + x.unit + ")").join(", ") +
            ". Sjekk pakningsstørrelse og faktisk antall. Ulike enheter trekkes ikke automatisk fra.";
          box.append(maybe);
        }
        box.append(
          text,
          btn("Legg til " + need, () => run(() => save(need))),
          document.createTextNode(" "),
          btn("Legg til alle " + qty, () => run(() => save(qty))),
        );
        notice.append(box);
      } else await save(qty);
    }),
  );
  async function createLocation() {
    const name = window.prompt("Navn (f.eks. Fryser 2 eller Stor fryseboks)");
    if (name === null) return;
    const value = name.trim();
    if (!value || value.length > 60) { msg("Navnet må ha 1–60 tegn."); return; }
    const place = window.prompt("Hvor står den? (f.eks. Bod, Kjøkken, Utebod)", "");
    if (place === null) return;
    const kind = window.prompt("Type (Fryser, Kjøleskap, Skap, Annet)", "Fryser");
    if (kind === null) return;
    check(await db.from("storage_locations").insert({family_id:family.id,name:value,place:place.trim(),kind:kind.trim() || "Annet"}));
    await refresh(); $("loc").value=value; msg("✅ Oppbevaringssted opprettet.");
  }
  async function renameLegacyLocation(oldName) {
    const entered = window.prompt(`Nytt navn på ${oldName}`, oldName);
    if (entered === null) return;
    const name = entered.trim();
    if (!name || name.length > 60) { msg("Navnet må ha 1–60 tegn."); return; }
    if (name === oldName) return;
    if (locations.some(loc => norm(loc.name) === norm(name)) ||
        pantry.some(x => norm(x.location) === norm(name)) ||
        freezerPackages.some(x => norm(x.location) === norm(name))) {
      msg("Navnet er allerede i bruk. Velg et annet navn."); return;
    }
    const place = window.prompt("Hvor står fryseren? (valgfritt)", "");
    if (place === null) return;
    if (!window.confirm(`Endre ${oldName} til ${name}? Registrerte varer og enkeltpakker flyttes til det nye navnet.`)) return;
    // Opprett nytt navngitt lagringssted før varer flyttes. Ved feil beholdes det gamle navnet.
    check(await db.from("storage_locations").insert({family_id:family.id,name,place:place.trim(),kind:"Fryser"}));
    check(await db.from("pantry_items").update({location:name}).eq("family_id",family.id).eq("location",oldName));
    const affected = freezerPackages.filter(x => x.location === oldName);
    if (affected.length) check(await db.from("freezer_packages").update({location:name}).eq("family_id",family.id).eq("location",oldName));
    await refresh(); await loadPackages();
    msg(`✅ ${oldName} er endret til ${name}.`);
  }
  async function editLocation(loc) {
    const name=window.prompt("Nytt navn",loc.name); if(name===null)return;
    const value=name.trim(); if(!value || value.length>60){msg("Ugyldig navn.");return;}
    const place=window.prompt("Plassering",loc.place || ""); if(place===null)return;
    // Oppdater vareplasseringer først. Hvis en oppdatering feiler, vis feil og stopp.
    if(value!==loc.name) check(await db.from("pantry_items").update({location:value})
      .eq("family_id",family.id).eq("location",loc.name));
    if(value!==loc.name && freezerPackages.some(x => x.location === loc.name))
      check(await db.from("freezer_packages").update({location:value}).eq("family_id",family.id).eq("location",loc.name));
    check(await db.from("storage_locations").update({name:value,place:place.trim()})
      .eq("id",loc.id).eq("family_id",family.id));
    await refresh(); await loadPackages(); msg("✅ Navn og plassering er oppdatert.");
  }
  async function deleteLocation(loc) {
    if(pantry.some(x=>x.location===loc.name)) { msg("⚠️ Flytt eller slett varene før oppbevaringsstedet fjernes."); return; }
    if(!window.confirm("Slette oppbevaringsstedet «"+loc.name+"»?"))return;
    check(await db.from("storage_locations").delete().eq("id",loc.id).eq("family_id",family.id));
    await refresh(); msg("✅ Oppbevaringssted slettet.");
  }
  $("newFreezer")?.addEventListener("click",()=>run(createLocation));
  $("expiryFilter").addEventListener("change",render);
  $("stockAdd").addEventListener("click", () =>
    run(async () => {
      const name = $("sname").value.trim(),
        qty = Number($("sqty").value);
      if (!name || !valid(qty)) {
        msg("Oppgi vare og gyldig antall.");
        return;
      }
      const file=$("stockPhoto").files?.[0];
      const path=await uploadPhoto(file);
      try {await addStock(name, qty, $("sunit").value, $("loc").value, null, path, $("stockExpiry").value || null);}
      catch(e) {if(path)await db.storage.from("family-images").remove([path]);throw e;}
      $("stockPhoto").value="";
      $("stockExpiry").value="";
      $("sname").value = "";
      msg("✅ Lageret er oppdatert.");
    }),
  );
  const defaultQuick = [
    ["🥛","Melk",1,"liter","Kjøleskap"],["☕","Kaffe",1,"poser","Kjøkkenskap"],
    ["🍞","Brød",1,"stk","Kjøkkenskap"],["🥚","Egg",1,"stk","Kjøleskap"],
    ["🍝","Pasta",1,"pakker","Kjøkkenskap"],["🍚","Ris",1,"pakker","Kjøkkenskap"]
  ];
  let quickItems=[];
  let quickPhotoFile=null;
  let quickPhotoPath=null;
  let quickPhotoRemoved=false;
  let quickPreviewUrl=null;
  async function quickPhotoView(path, target) {
    if(!path)return;
    const url=await imageFor({image_path:path});
    if(url && target.isConnected) {target.src=url;target.hidden=false;}
  }
  function updateQuickPreview(){
    const img=$("quickPhotoPreview");
    if(quickPreviewUrl){window.URL.revokeObjectURL(quickPreviewUrl);quickPreviewUrl=null;}
    img.removeAttribute("src");img.hidden=true;
    if(quickPhotoFile){quickPreviewUrl=window.URL.createObjectURL(quickPhotoFile);img.src=quickPreviewUrl;img.hidden=false;}
    else if(quickPhotoPath&&!quickPhotoRemoved)quickPhotoView(quickPhotoPath,img).catch(()=>{});
  }
  async function loadQuick() {
    const res=await db.from("quick_stock_buttons").select("*").eq("family_id",family.id).order("sort_order").order("created_at");
    quickItems=check(res);
    if(!quickItems.length){
      // Seed defaults only for a new family; do not recreate buttons after the last deletion.
      const marker=await db.from("quick_stock_settings").select("family_id").eq("family_id",family.id).maybeSingle();
      check(marker);
      if(!marker.data){
        check(await db.from("quick_stock_settings").insert({family_id:family.id}));
        check(await db.from("quick_stock_buttons").insert(defaultQuick.map(([emoji,name,quantity,unit,location],i)=>({family_id:family.id,emoji,name,quantity,unit,location,sort_order:i}))));
        quickItems=check(await db.from("quick_stock_buttons").select("*").eq("family_id",family.id).order("sort_order"));
      }
    }
    renderQuick();
  }
  function renderQuick() {
    const box=$("quick");box.replaceChildren();
    quickItems.forEach(x=>{
      const showPhoto=!!x.image_path && x.display_mode!=="emoji";
      const button=btn(`${showPhoto?"":(x.emoji||"📦")+" "}${x.name}`,()=>run(async()=>{
        await addStock(x.name,Number(x.quantity),x.unit,x.location,null,x.image_path||null);
        msg(`✅ ${x.quantity} ${x.unit} ${x.name} lagt til i ${x.location}`);
      }));
      if(showPhoto){
        const img=document.createElement("img");img.alt="";img.hidden=true;
        img.style.cssText="width:32px;height:32px;object-fit:cover;border-radius:7px;vertical-align:middle;margin-right:5px";
        button.prepend(img);quickPhotoView(x.image_path,img).catch(()=>{});
      }
      button.style.cssText += ";padding:6px 8px;min-height:44px;display:inline-flex;align-items:center;gap:2px";
      box.append(button);
    });
    const editor=$("quickEditorList");editor.replaceChildren();
    quickItems.forEach((x,i)=>{
      const row=document.createElement("div");row.className="row";
      const name=document.createElement("strong");name.textContent=`${x.emoji||"📦"} ${x.name} · ${x.quantity} ${x.unit} · ${x.location}`;
      const actions=document.createElement("div");actions.className="actions";
      actions.append(btn("✏️ Endre",()=>fillQuick(x)),btn("↑",()=>run(()=>moveQuick(x,i-1))),btn("↓",()=>run(()=>moveQuick(x,i+1))),btn("🗑️ Fjern",()=>run(async()=>{
        if(!confirm(`Fjerne hurtigknappen ${x.name}? Dette sletter ikke lagervaren.`))return;
        check(await db.from("quick_stock_buttons").delete().eq("id",x.id).eq("family_id",family.id));await loadQuick();
      })));
      row.append(name,actions);editor.append(row);
    });
    const loc=$("quickLocation"),selected=loc.value;
    loc.replaceChildren();
    allStorageNames().forEach(x=>loc.add(new Option(x,x)));
    if([...loc.options].some(x=>x.value===selected))loc.value=selected;
  }
  function fillQuick(x) {
    $("quickId").value=x?.id||"";$("quickName").value=x?.name||"";
    $("quickEmoji").value=x?.emoji||"📦";$("quickQuantity").value=x?.quantity||1;
    $("quickUnit").value=x?.unit||"stk";$("quickLocation").value=x?.location||"Kjøkkenskap";
    $("quickDisplayMode").value=x?.display_mode||"auto";
    quickPhotoFile=null;quickPhotoPath=x?.image_path||null;quickPhotoRemoved=false;
    $("quickCamera").value="";$("quickGallery").value="";updateQuickPreview();
    $("quickEditor").open=true;
  }
  async function moveQuick(x,index) {
    if(index<0||index>=quickItems.length)return;
    const ids=quickItems.map(y=>y.id),from=ids.indexOf(x.id);
    [ids[from],ids[index]]=[ids[index],ids[from]];
    for(let i=0;i<ids.length;i++)check(await db.from("quick_stock_buttons").update({sort_order:i}).eq("id",ids[i]).eq("family_id",family.id));
    await loadQuick();
  }
  for(const id of ["quickCamera","quickGallery"]){
    $(id).addEventListener("change",e=>{
      const file=e.target.files?.[0];if(!file)return;
      quickPhotoFile=file;quickPhotoRemoved=false;updateQuickPreview();
    });
  }
  $("quickTakePhoto").addEventListener("click",()=>$("quickCamera").click());
  $("quickChoosePhoto").addEventListener("click",()=>$("quickGallery").click());
  $("quickRemovePhoto").addEventListener("click",()=>{quickPhotoFile=null;quickPhotoPath=null;quickPhotoRemoved=true;updateQuickPreview();});
  $("quickEmojiPicker").addEventListener("change",e=>{
    if(e.target.value)$("quickEmoji").value=e.target.value;
  });
  $("quickNew").addEventListener("click",()=>fillQuick(null));
  $("quickCancel").addEventListener("click",()=>fillQuick(null));
  $("quickSave").addEventListener("click",()=>run(async()=>{
    const name=$("quickName").value.trim(),emoji=$("quickEmoji").value.trim()||"📦",quantity=Number($("quickQuantity").value);
    const unit=$("quickUnit").value,location=$("quickLocation").value,id=$("quickId").value;
    if(!name||name.length>100||!Number.isFinite(quantity)||quantity<=0||quantity>9999||!location)throw Error("Oppgi gyldig navn, antall og lagringssted.");
    const data={name,emoji,quantity,unit,location,display_mode:$("quickDisplayMode").value};
    let uploaded=null;
    if(quickPhotoFile){uploaded=await uploadPhoto(quickPhotoFile);data.image_path=uploaded;}
    else if(quickPhotoRemoved)data.image_path=null;
    try{
      if(id)check(await db.from("quick_stock_buttons").update(data).eq("id",id).eq("family_id",family.id));
      else check(await db.from("quick_stock_buttons").insert({...data,family_id:family.id,sort_order:quickItems.length}));
    }catch(e){if(uploaded)await db.storage.from("family-images").remove([uploaded]);throw e;}
    fillQuick(null);await loadQuick();msg("✅ Hurtigknapp lagret.");
  }));
  loadQuick().catch(e=>msg("Kunne ikke laste hurtigknapper: " + e.message));
  async function lookupKassalapp() {
    const box = $("livePriceResult");
    box.hidden = false;
    box.replaceChildren();
    const vare = $("name").value.trim();
    if (vare.length < 2 || vare.length > 100) {
      box.textContent = "Skriv inn minst 2 tegn i varenavnet.";
      return;
    }
    box.textContent = "Henter priser fra Kassalapp ...";
    try {
      const sessionResult = await db.auth.getSession();
      if (sessionResult.error || !sessionResult.data.session) {
        box.textContent = "Logg inn for å søke etter priser.";
        return;
      }
      const result = await db.functions.invoke("kassalapp-priser", {
        body: { vare },
      });
      if (result.error) {
        let detail = result.error.message || "Ukjent feil";
        try {
          if (result.error.context) {
            const j = await result.error.context.json();
            detail = j.error || j.message || detail;
          }
        } catch (e) {}
        throw Error(detail);
      }
      const payload = result.data || {};
      if (payload.error) throw Error(payload.error);
      const rawAll = Array.isArray(payload.produkter)
        ? payload.produkter
        : Array.isArray(payload.data)
          ? payload.data
          : [];
      const raw=rawAll.map(entry=>{
        const product=entry.product||entry;
        const filtered=priceCandidates(entry);
        return {...entry,product:{...product,prices:filtered,current_price:null,price:null}};
      }).filter(entry=>priceCandidates(entry).length);
      box.replaceChildren();
      const heading = document.createElement("strong");
      heading.textContent = "Pristreff for " + vare;
      box.append(heading);
      if (!raw.length) {
        const p = document.createElement("p");
        p.textContent =
          "Ingen produkter ble returnert. Sjekk funksjonsloggen i Supabase og at Kassalapp-nøkkelen virker.";
        box.append(p);
        return;
      }
      const intro = document.createElement("p");
      intro.className = "muted";
      intro.textContent =
        "Velg riktig merke og pakningsstørrelse. Ulike produkter kan ikke sammenlignes direkte. Prisene er fra Kassalapp og kan avvike i butikk.";
      box.append(intro);
      let count = 0;
      const ordered = [...raw].sort((a, b) => {
        const price = (item) => Number((item.product || item).current_price);
        const x = (a.product || a).current_price,
          y = (b.product || b).current_price;
        return (
          (x == null || !Number.isFinite(price(a)) ? Infinity : price(a)) -
          (y == null || !Number.isFinite(price(b)) ? Infinity : price(b))
        );
      });
      for (const item of ordered.slice(0, 30)) {
        const product = item.product || item;
        const name = String(
          product.name ||
            product.product_name ||
            product.title ||
            "Ukjent produkt",
        );
        const brand = String(product.brand || product.brand_name || "");
        const size = String(
          product.weight || product.size || product.package_size || "",
        );
        const candidates = Array.isArray(product.prices)
          ? [...product.prices]
          : Array.isArray(item.prices)
            ? [...item.prices]
            : [];
        if (product.current_price != null)
          candidates.push({
            current_price: product.current_price,
            store: product.store,
          });
        else if (!candidates.length && product.price != null)
          candidates.push({
            price: product.price,
            store: product.store || product.store_name,
          });
        const storeLabel = (v) => {
          if (typeof v === "string") return v;
          if (v && typeof v === "object")
            return String(
              v.name ||
                v.store_name ||
                v.chain ||
                v.vendor ||
                v.code ||
                "Butikk ikke oppgitt",
            );
          return "Butikk ikke oppgitt";
        };
        const prices = candidates
          .map((p) => ({
            value: Number(p.price ?? p.current_price ?? p.amount),
            store: storeLabel(
              p.store || p.store_name || p.vendor || product.store,
            ),
          }))
          .filter((p) => Number.isFinite(p.value) && p.value >= 0)
          .sort((a, b) => a.value - b.value);
        const row = document.createElement("div");
        row.className = "row";
        const title = document.createElement("strong");
        title.textContent =
          name + (brand ? " · " + brand : "") + (size ? " · " + size : "");
        row.append(title);
        // Vis produktbilde hvis Kassalapp oppgir en gyldig HTTPS-adresse.
        const imageValue =
          typeof product.image === "string"
            ? product.image
            : product.image && typeof product.image === "object"
              ? product.image.url || product.image.src || ""
              : "";
        if (typeof imageValue === "string") {
          try {
            const imageUrl = new window.URL(imageValue);
            if (imageUrl.protocol === "https:") {
              const img = document.createElement("img");
              img.src = imageUrl.href;
              img.alt = "Produktbilde: " + name;
              img.loading = "lazy";
              img.decoding = "async";
              img.referrerPolicy = "no-referrer";
              img.style.cssText =
                "width:84px;height:84px;object-fit:contain;float:left;margin:0 14px 10px 0;border-radius:8px;background:#f8faf8";
              img.addEventListener("error", () => {
                img.removeAttribute("src");
                img.alt = "Bilde utilgjengelig";
                img.style.background = "#edf2ee";
              });
              row.prepend(img);
              row.style.display = "flow-root";
            }
          } catch (e) {}
        }
        const detail = document.createElement("div");
        detail.className = "muted";
        detail.textContent = prices.length
          ? "Registrert pris for produktet: " +
            kr(prices[0].value) +
            " · " +
            prices[0].store
          : "Ingen lesbar butikkpris i dette treffet";
        row.append(detail);
        const foundGtin=gtinDetails(item).gtin;
        const approved=familyProducts.find(p=>p.gtin===foundGtin);
        const identity=document.createElement('div');identity.className='muted';
        identity.textContent='GTIN: '+(foundGtin||'ikke tilgjengelig')+' · Pakning: '+(size||'ikke oppgitt')+
          ' · '+(!foundGtin?'🔴 Kan ikke bekreftes med GTIN':approved?'🟢 Tidligere godkjent GTIN':'🟡 Nytt GTIN, kontroller produktet');
        row.append(identity);
        if (prices.length) {
          const pick = btn("✅ Bruk produkt, pris og butikk", () => {
            const selectedCode=gtinDetails(item).gtin;
            if(!confirm('Bruk dette produktet?\n\n'+name+'\nGTIN: '+(selectedCode||'mangler')+
              '\nPakning: '+(size||'ukjent')+'\nPris: '+kr(prices[0].value)+' hos '+prices[0].store+
              '\n\nKontroller at dette er riktig produkt og pakning.'))return;
            $("name").value = name;
            $("price").value = prices[0].value;
            // Behold GTIN fra nøyaktig produktet som ble valgt i første prissøk.
            const selectedGtin = gtinDetails(item).gtin;
            selectedProduct = {name, image_url: safeImage(imageValue), ean: selectedGtin,
              gtin: selectedGtin, package_size: size || name};
            const allowed = Array.from($("store").options).find(
              (o) => norm(o.value) === norm(prices[0].store),
            );
            if (allowed) $("store").value = allowed.value;
            showBestOffer();
            box.hidden = true;
          });
          row.append(pick);
        }
        box.append(row);
        count++;
      }
      if (!count) box.append(document.createTextNode("Ingen treff."));
    } catch (e) {
      box.textContent =
        "Prissøk feilet: " +
        (e?.message || String(e)) +
        ". Kontroller Edge Function-logger og innlogging.";
    }
  }
  $("shopStoreFilter")?.addEventListener("change", render);
  $("livePrice").addEventListener("click", () => run(lookupKassalapp));
  $("name").addEventListener("input", () => {
    if (selectedProduct && norm(selectedProduct.name) !== norm($("name").value)) selectedProduct = null;
    showBestOffer();
  });
  $("stockCategory")?.addEventListener("change", render);
  $("stockReset")?.addEventListener("click", () => {
    $("search").value = "";
    $("freezerFilter").value = "";
    $("stockCategory").value = "";
    render();
  });
  $("freezerFilter")?.addEventListener("change", render);
  $("search").addEventListener("input", render);
  $("offerSearch").addEventListener("input", render);
  $("transferAll").addEventListener("click", () =>
    run(async () => {
      for (const x of shopping.filter((x) => x.purchased && !x.transferred))
        await transfer(x);
      msg("✅ Kjøpte varer er overført til lageret.");
    }),
  );
  $("offerAdd").addEventListener("click", () =>
    run(async () => {
      const name = $("offerName").value.trim(),
        price = Number($("offerPrice").value),
        from = $("offerFrom").value,
        until = $("offerUntil").value;
      if (
        !name ||
        !$("offerPrice").value ||
        !Number.isFinite(price) ||
        price < 0 ||
        !from ||
        !until ||
        until < from
      ) {
        msg("Oppgi produkt, tilbudspris og gyldige datoer.");
        return;
      }
      const source = $("offerUrl").value.trim();
      if (source && !/^https:\/\//i.test(source)) {
        msg("Kildelenken må begynne med https://");
        return;
      }
      check(
        await db.from("product_offers").insert({
          family_id: family.id,
          product_name: name,
          brand: $("offerBrand").value.trim() || null,
          package_size: $("offerSize").value.trim() || null,
          store: $("offerStore").value,
          offer_price: price,
          valid_from: from,
          valid_until: until,
          source_url: source || null,
        }),
      );
      $("offerName").value = "";
      $("offerPrice").value = "";
      await refresh();
      msg("✅ Tilbud registrert.");
    }),
  );
  setInterval(() => {
    if (family && !busy && !activePricePanel && !scannerWorking && !$('scannerDetails')?.open) refresh().catch(err);
  }, 15000);
  if ("serviceWorker" in navigator && location.protocol === "https:")
    navigator.serviceWorker.register("./service-worker.js").catch(() => {});

  // v40.0 - Familiedelte middagsmaler og lagrede handlelister.
  let savedLists=[], activeSavedList=null, savedListItems=[];
  const savedUI=document.createElement('details');
  savedUI.id='savedListsPanel';savedUI.className='card';
  savedUI.innerHTML=`<summary style="cursor:pointer;font-weight:bold">📋 Lagrede handlelister og middagsmaler</summary>
    <div style="padding-top:12px"><div class="actions"><button type="button" id="savedNew">➕ Ny liste</button><button type="button" id="savedReload">Oppdater</button></div>
    <div id="savedListOverview" aria-live="polite"></div>
    <div id="savedEditor" hidden>
      <hr><label for="savedName">Listenavn</label><input id="savedName" maxlength="120" placeholder="For eksempel Taco fredag">
      <label for="savedType">Type</label><select id="savedType"><option value="middag">Middagsmal</option><option value="handleliste">Handleliste</option></select>
      <div class="actions"><button type="button" id="savedSave">💾 Lagre liste</button><button type="button" id="savedClose">Lukk</button></div>
      <h4>Ingredienser / varer</h4><div id="savedItemRows"></div>
      <label for="savedItemName">Produkt</label><input id="savedItemName" maxlength="150" placeholder="For eksempel kjøttdeig">
      <div class="grid"><div><label for="savedItemQty">Mengde</label><input id="savedItemQty" type="number" min="0.001" max="999999" step="any" value="1"></div>
      <div><label for="savedItemUnit">Enhet</label><select id="savedItemUnit"><option>stk</option><option>pakker</option><option>kg</option><option>g</option><option>liter</option><option>dl</option><option>poser</option></select></div></div>
      <button type="button" id="savedAddItem">➕ Legg til produkt</button>
        <button type="button" id="savedRepairImages" class="wide">🖼️ Hent manglende bilder</button>
        <button type="button" id="savedTransfer" class="primary wide">🛒 Legg hele listen til handlelisten</button>
      <div id="savedTransferReview" class="card" hidden></div>
      <p id="savedTransferFeedback" class="muted" aria-live="polite"></p>
      <p class="muted">Ved overføring får du velge hva som skal skje med varer som allerede finnes.</p>
    </div></div>`;
  const shopSection=$('shop');
  shopSection.insertBefore(savedUI,shopSection.firstElementChild?.nextSibling||null);
  function savedStatus(t){msg(t);}
  async function loadSavedLists(){
    if(!family)return;
    savedLists=check(await db.from('saved_lists').select('*').eq('family_id',family.id).order('updated_at',{ascending:false}));
    renderSavedLists();
  }
    function sameProduct(a,b){
      if(a.unit!==b.unit)return false;
      const ga=validGtin(a.gtin),gb=validGtin(b.gtin);
      if(ga&&gb)return ga===gb;
      // Without two verified codes, only exact name and compatible package size is a candidate.
      return norm(a.name)===norm(b.name)&&(!a.package_size||!b.package_size||norm(a.package_size)===norm(b.package_size));
    }
    async function saveShoppingToLists(item){
      await loadSavedLists();
      if(!savedLists.length){msg('Opprett en lagret handleliste eller middagsmal først.');savedUI.open=true;return;}
      const dialog=document.createElement('dialog');dialog.className='save-lists-dialog';
      const heading=document.createElement('h3');heading.textContent='📋 Lagre «'+item.name+'» i lister';
      const info=document.createElement('p');info.textContent='Velg én eller flere lister. Varen beholdes i handlelisten.';
      const options=document.createElement('div');
      const selected=[];
      for(const list of savedLists){
        const label=document.createElement('label');label.className='saved-check';
        const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.value=list.id;
        label.append(checkbox,document.createTextNode(' '+list.name));options.append(label);selected.push(checkbox);
      }
      const footer=document.createElement('div');footer.className='actions';
      const cancel=btn('Avbryt',()=>dialog.close());
      const save=btn('💾 Lagre i valgte lister',()=>run(async()=>{
        const chosen=selected.filter(c=>c.checked).map(c=>c.value);
        if(!chosen.length){msg('Velg minst én liste.');return;}
        let added=0,existing=0;
        for(const listId of chosen){
          const rows=check(await db.from('saved_list_items').select('*').eq('list_id',listId));
          const found=rows.find(x=>sameProduct(x,item));
          if(found){
            const patch={};
            if(!found.image_path&&!found.image_url){
              if(item.image_path)patch.image_path=item.image_path;
              else if(item.image_url)patch.image_url=item.image_url;
            }
            if(!found.gtin&&validGtin(item.gtin))patch.gtin=validGtin(item.gtin);
            if(!found.package_size&&item.package_size)patch.package_size=item.package_size;
            if(Object.keys(patch).length)check(await db.from('saved_list_items').update(patch).eq('id',found.id).eq('list_id',listId));
            existing++;continue;
          }
          check(await db.from('saved_list_items').insert({list_id:listId,name:item.name,quantity:item.quantity,unit:item.unit,
            sort_order:rows.length,image_path:item.image_path||null,image_url:item.image_url||null,
            gtin:validGtin(item.gtin)||null,package_size:item.package_size||null}));added++;
        }
        dialog.close();await loadSavedLists();
        if(activeSavedList&&chosen.includes(activeSavedList.id))await openSavedList(activeSavedList);
        msg('✅ Lagt i '+added+' lister. '+existing+' hadde allerede produktet.');
      }));
      footer.append(cancel,save);dialog.append(heading,info,options,footer);
      dialog.addEventListener('close',()=>dialog.remove());document.body.append(dialog);dialog.showModal();
    }
  function renderSavedLists(){
    const box=$('savedListOverview');box.replaceChildren();
    if(!savedLists.length)box.textContent='Ingen lagrede lister ennå.';
    savedLists.forEach(x=>{
      const row=document.createElement('div');row.className='row';
      const label=document.createElement('strong');label.textContent=(x.type==='middag'?'🍽️ ':'🛒 ')+x.name;
      const actions=document.createElement('div');actions.className='actions';
      actions.append(btn('Åpne / rediger',()=>run(()=>openSavedList(x))),btn('🗑️ Slett',()=>run(async()=>{
        if(!confirm('Slette listen «'+x.name+'»? Varer i aktiv handleliste blir ikke slettet.'))return;
        check(await db.from('saved_lists').delete().eq('id',x.id).eq('family_id',family.id));
        if(activeSavedList?.id===x.id){activeSavedList=null;$('savedEditor').hidden=true;}
        await loadSavedLists();
      })));
      row.append(label,actions);box.append(row);

    });
  }
  async function openSavedList(x){
    activeSavedList=x||null;
    $('savedEditor').hidden=false;
    $('savedName').value=x?.name||'';$('savedType').value=x?.type||'middag';
    savedListItems=x?check(await db.from('saved_list_items').select('*').eq('list_id',x.id).order('sort_order')):[];
    $('savedTransfer').hidden=!x;
    renderSavedItems();savedUI.open=true;
  }
  async function repairSavedImages(){
    if(!activeSavedList)throw Error('Åpne en lagret liste først.');
    await refresh();
    const rows=check(await db.from('saved_list_items').select('*').eq('list_id',activeSavedList.id));
    let updated=0,missing=0;
    for(const x of rows){
      if((x.image_path||x.image_url)&&x.gtin)continue;
      const candidates=shopping.filter(y=>y.unit===x.unit&&
        ((validGtin(x.gtin)&&validGtin(y.gtin)&&validGtin(x.gtin)===validGtin(y.gtin))||
        (norm(x.name)===norm(y.name)&&(!x.package_size||!y.package_size||norm(x.package_size)===norm(y.package_size)))));
      const withPhoto=candidates.filter(y=>y.image_path||y.image_url);
      if(!withPhoto.length){missing++;continue;}
      const source=withPhoto.find(y=>validGtin(x.gtin)&&validGtin(y.gtin)===validGtin(x.gtin))||withPhoto[0];
      if(!confirm('Hente bilde til «'+x.name+'» fra aktiv handleliste («'+source.name+'»)? Kontroller at produkt og pakning stemmer.'))continue;
      const patch={};
      if(!x.image_path&&!x.image_url){if(source.image_path)patch.image_path=source.image_path;else patch.image_url=source.image_url;}
      if(!x.gtin&&validGtin(source.gtin))patch.gtin=validGtin(source.gtin);
      if(!x.package_size&&source.package_size)patch.package_size=source.package_size;
      if(Object.keys(patch).length){
        check(await db.from('saved_list_items').update(patch).eq('id',x.id).eq('list_id',activeSavedList.id));updated++;
      }
    }
    await openSavedList(activeSavedList);
    msg('✅ '+updated+' lagrede varer oppdatert. '+missing+' uten passende bilde i aktiv handleliste.');
  }
  function renderSavedItems(){
    const box=$('savedItemRows');box.replaceChildren();
    if(!savedListItems.length)box.textContent='Ingen produkter registrert.';
    savedListItems.forEach(x=>{
      const row=document.createElement('div');row.className='row';
      const label=document.createElement('span');label.textContent=`${productFavorite(x)?"❤️ ":""}${x.name} · ${x.quantity} ${x.unit}${packageInfo(x.package_size||registeredProduct(x)?.package_size)?" · Pakning: "+packageLabel(x):""}`;
      const actions=document.createElement('div');actions.className='actions';
      actions.append(btn('✏️ Endre',()=>run(async()=>{
        const name=prompt('Produktnavn',x.name);if(name===null)return;
        const qty=prompt('Mengde',String(x.quantity));if(qty===null)return;
        const unit=prompt('Enhet',x.unit);if(unit===null)return;
        const n=Number(qty.replace(',','.'));
        if(!name.trim()||name.trim().length>150||!Number.isFinite(n)||n<=0||n>999999||!unit.trim()||unit.length>30)throw Error('Ugyldig produkt, mengde eller enhet.');
        check(await db.from('saved_list_items').update({name:name.trim(),quantity:n,unit:unit.trim()}).eq('id',x.id).eq('list_id',activeSavedList.id));
        await openSavedList(activeSavedList);
      })),btn('Fjern',()=>run(async()=>{
        if(!confirm('Fjerne '+x.name+' fra malen?'))return;
        check(await db.from('saved_list_items').delete().eq('id',x.id).eq('list_id',activeSavedList.id));
        await openSavedList(activeSavedList);
      })));
      row.append(label,actions);box.append(row);
      if(x.image_path||x.image_url)imageFor(x).then(url=>{if(url){row.prepend(imageNode(url,x.name));row.style.display='flow-root';}}).catch(console.warn);
    });
  }
  async function saveSavedList(){
    const name=$('savedName').value.trim(),type=$('savedType').value;
    if(!name||name.length>120)throw Error('Skriv et listenavn på maks 120 tegn.');
    const data={name,type};
    if(activeSavedList){
      check(await db.from('saved_lists').update(data).eq('id',activeSavedList.id).eq('family_id',family.id));
      activeSavedList={...activeSavedList,...data};
    }else{
      activeSavedList=check(await db.from('saved_lists').insert({...data,family_id:family.id,created_by:user.id}).select('*').single());
    }
    $('savedTransfer').hidden=false;
    await loadSavedLists();savedStatus('✅ Listen er lagret.');
  }
  async function addSavedListItem(){
    if(!activeSavedList)await saveSavedList();
    const name=$('savedItemName').value.trim(),quantity=Number($('savedItemQty').value),unit=$('savedItemUnit').value;
    if(!name||name.length>150||!Number.isFinite(quantity)||quantity<=0||quantity>999999)throw Error('Oppgi gyldig produkt og mengde.');
    const matched=shopping.find(x=>norm(x.name)===norm(name)&&x.unit===unit&&!x.purchased) || shopping.find(x=>norm(x.name)===norm(name)&&x.unit===unit);
    check(await db.from('saved_list_items').insert({list_id:activeSavedList.id,name,quantity,unit,sort_order:savedListItems.length,
      image_path:matched?.image_path||null,image_url:matched?.image_url||null,gtin:validGtin(matched?.gtin)||null,
      package_size:matched?.package_size||null}));
    $('savedItemName').value='';$('savedItemQty').value='1';
    await openSavedList(activeSavedList);await loadSavedLists();
  }
    // v40.2.16: preview all decisions before writing to Supabase.
    let savedTransferBusy=false;
    async function transferSavedList(){
      if(savedTransferBusy)return;
      const feedback=$('savedTransferFeedback');
      if(!activeSavedList||!savedListItems.length)throw Error('Legg til produkter i listen først.');
      feedback.textContent='Kontrollerer listen ...';
      await refresh();
      const imported=check(await db.from('saved_list_imports').select('*').eq('family_id',family.id));
      const current=shopping.filter(x=>!x.purchased);
      const rows=savedListItems.map(source=>{
        const item=identifiedItem(source);
        const prior=imported.find(r=>r.list_id===activeSavedList.id&&r.saved_item_id===item.id);
        const stillPresent=!!(prior?.shopping_item_id&&shopping.some(x=>x.id===prior.shopping_item_id));
        const matches=current.filter(x=>sameProduct(x,item));
        const onList=matches.reduce((s,x)=>s+Number(x.quantity),0);
        const home=pantry.filter(x=>sameProduct(x,item)&&Number(x.quantity)>0&&(!x.expiry_date||expiryDays(x.expiry_date)>=0)).reduce((s,x)=>s+Number(x.quantity),0);
        const quantity=Number(item.quantity);
        const needed=Math.max(0,quantity-home-onList);
        return {item,prior,stillPresent,onList,home,needed,uncertain:!validGtin(item.gtin),defaultAction:stillPresent?'skip':prior?'skip':onList||home?'recommended':'all'};
      });
      const panel=$('savedTransferReview');panel.hidden=false;panel.replaceChildren();
      const header=document.createElement('h4');header.textContent='🛒 Gjennomgå overføring: '+rows.length+' varer';panel.append(header);
      const summary=document.createElement('p');summary.className='muted';
      summary.textContent=rows.filter(r=>r.defaultAction==='all').length+' nye · '+rows.filter(r=>r.onList>0).length+' på handlelisten · '+rows.filter(r=>r.home>0).length+' på lager · '+rows.filter(r=>r.uncertain).length+' uten GTIN. Ingen varer endres før du godkjenner.';panel.append(summary);
      const bulkLabel=document.createElement('label');bulkLabel.textContent='Standardvalg for varer som ikke allerede er overført';panel.append(bulkLabel);
      const bulk=document.createElement('select');
      [['default','Bruk anbefalt antall, nye varer fullt antall'],['all','Legg til hele mengden'],['skip','Hopp over alle']].forEach(([v,t])=>{const o=document.createElement('option');o.value=v;o.textContent=t;bulk.append(o);});panel.append(bulk);
      const list=document.createElement('div');panel.append(list);
      const selects=[];
      rows.forEach(r=>{
        const row=document.createElement('div');row.className='row';
        const title=document.createElement('strong');title.textContent=r.item.name+' · '+r.item.quantity+' '+r.item.unit;row.append(title);
        const sub=document.createElement('div');sub.className='muted';
        sub.textContent=(r.stillPresent?'Allerede overført · ':'')+'Handleliste: '+r.onList+' · Lager: '+r.home+' · Forslag: '+r.needed+(r.uncertain?' · ⚠️ GTIN mangler':'');row.append(sub);
        const select=document.createElement('select');select.style.width='100%';
        [['skip','Ikke legg til'],['recommended','Legg til anbefalt antall ('+r.needed+')'],['all','Legg til hele mengden ('+r.item.quantity+')']].forEach(([v,t])=>{const o=document.createElement('option');o.value=v;o.textContent=t;select.append(o);});
        select.value=r.defaultAction;row.append(select);list.append(row);selects.push(select);
      });
      bulk.addEventListener('change',()=>rows.forEach((r,i)=>{if(r.stillPresent)return;selects[i].value=bulk.value==='default'?r.defaultAction:bulk.value;}));
      const actions=document.createElement('div');actions.className='actions';panel.append(actions);
      actions.append(btn('❌ Avbryt',()=>{panel.hidden=true;feedback.textContent='Overføring avbrutt. Ingen endringer gjort.';}));
      actions.append(btn('✅ Overfør valgte varer',()=>run(async()=>{
        if(savedTransferBusy)return;
        const decisions=rows.map((r,i)=>({...r,action:selects[i].value}));
        const count=decisions.filter(r=>r.action!=='skip'&&!r.stillPresent&&(r.action==='all'?Number(r.item.quantity):r.needed)>0).length;
        if(!confirm('Overføre '+count+' varelinjer? Valgene kan ikke angres samlet.'))return;
        savedTransferBusy=true;let added=0,skipped=0;
        panel.querySelectorAll('button,select').forEach(el=>el.disabled=true);
        try{
          for(const r of decisions){
            if(r.stillPresent){skipped++;continue;}
            const qty=r.action==='all'?Number(r.item.quantity):r.action==='recommended'?r.needed:0;
            // Only clear an old import marker when actually importing again.
            if(r.prior&&qty>0){check(await db.from('saved_list_imports').delete().eq('id',r.prior.id).eq('family_id',family.id));}
            if(r.prior&&qty===0){skipped++;continue;}
            if(qty>0){
              const inserted=check(await db.from('shopping_items').insert({family_id:family.id,name:r.item.name,quantity:qty,unit:r.item.unit,added_by:user.id,
                image_path:r.item.image_path||null,image_url:r.item.image_url||null,gtin:validGtin(r.item.gtin)||null,package_size:r.item.package_size||null}).select('*').single());
              try{check(await db.from('saved_list_imports').insert({family_id:family.id,list_id:activeSavedList.id,saved_item_id:r.item.id,shopping_item_id:inserted.id,quantity_added:qty}));}
              catch(e){throw Error('Varen '+r.item.name+' er lagt til, men importkoblingen feilet. Kontroller handlelisten før du prøver igjen: '+e.message);}
              added++;
            }else{
              check(await db.from('saved_list_imports').insert({family_id:family.id,list_id:activeSavedList.id,saved_item_id:r.item.id,quantity_added:0}));skipped++;
            }
          }
          panel.hidden=true;await refresh();
          feedback.textContent='✅ '+added+' varelinjer overført · '+skipped+' hoppet over.';
          savedStatus(feedback.textContent);
          if(added){try{await priceEntireShoppingList();}catch(e){feedback.textContent+=' Prissøk feilet: '+e.message;}}
        }catch(e){feedback.textContent='⚠️ Delvis overføring mulig ('+added+' lagt til). Kontroller handlelisten før nytt forsøk. '+e.message;throw e;}
        finally{savedTransferBusy=false;panel.querySelectorAll('button,select').forEach(el=>el.disabled=false);}
      })));
      feedback.textContent='Velg for alle varer i oversikten, og bekreft én gang.';
    }
  $('savedNew').addEventListener('click',()=>run(()=>openSavedList(null)));
  $('savedReload').addEventListener('click',()=>run(loadSavedLists));
  $('savedSave').addEventListener('click',()=>run(saveSavedList));
  $('savedClose').addEventListener('click',()=>{$('savedEditor').hidden=true;activeSavedList=null;});
  $('savedAddItem').addEventListener('click',()=>run(addSavedListItem));
  $('savedRepairImages').addEventListener('click',()=>run(repairSavedImages));
  $('savedTransfer').addEventListener('click',()=>run(transferSavedList));
  // Last inn når familiens aktive data er oppdatert.

  init().catch(err);

  // v40.2.23.1: kamera-skanning og trygg manuell GTIN-reserve.
  let scannerStream=null, scannerTimer=null, scannerWorking=false;
  function scannerStop(){
    if(typeof zxingControls!=='undefined' && zxingControls){try{zxingControls.stop();}catch(e){}zxingControls=null;}
    if(scannerTimer){clearTimeout(scannerTimer);scannerTimer=null;}
    if(scannerStream){scannerStream.getTracks().forEach(t=>t.stop());scannerStream=null;}
    const video=$("scannerVideo");if(video){video.pause();video.srcObject=null;video.hidden=true;}
  }
  function scannerValid(code){
    if(!/^(\d{8}|\d{13})$/.test(code))return false;
    const a=code.split('').map(Number),checkDigit=a.pop();
    return (10-(a.reverse().reduce((s,n,i)=>s+n*(i%2===0?3:1),0)%10))%10===checkDigit;
  }
    let scannerRequest=0;
  async function scannerLookup(code, searchName=""){
      scannerStop();const box=$("scannerResult");box.replaceChildren();
      code=String(code||$("scannerCode").value).trim();$("scannerCode").value=code;
      if(!scannerValid(code)){box.textContent='Ugyldig EAN-8/EAN-13. Kontroller sifrene.';return;}
      if(!family||!user){box.textContent='Logg inn først.';return;}
      const request=++scannerRequest; scannerWorking=true;
      box.textContent='🔎 Identifiserer GTIN '+code+' og undersøker priser ...';
      try{
        const known=[...familyProducts,...shopping,...pantry].find(x=>validGtin(x.gtin||x.product_ean||x.ean)===code);
        let matches=[];
        // Try direct GTIN through existing Edge Function. It may only support name searches.
        const queries=searchName?[searchName]:[code];
        if(!searchName && (known?.product_name||known?.name))queries.push(known.product_name||known.name);
        let failure=null;
        for(const query of queries){
          try{
            const session=await db.auth.getSession();if(!session.data?.session)throw Error('Logg inn på nytt.');
            const response=await db.functions.invoke('kassalapp-priser',{body:{vare:query,gtin:code}});
            if(response.error){let detail=response.error.message||'Prissøk feilet';try{const text=await response.error.context?.text();if(text){try{const parsed=JSON.parse(text);detail=parsed.error||parsed.message||text;}catch{detail=text;}}}catch{}throw Error(detail);}
            if(response.data?.error)throw Error(String(response.data.error));
            const entries=Array.isArray(response.data?.produkter)?response.data.produkter:Array.isArray(response.data?.data)?response.data.data:[];
            matches=entries.filter(entry=>gtinDetails(entry).gtin===code);
            if(matches.length)break;
          }catch(e){failure=e.message;}
        }
        if(request!==scannerRequest)return; scannerWorking=false;
        box.replaceChildren();
        const source=matches[0]?.product||matches[0]||known;
        if(!source){
            const note=document.createElement('p');note.textContent='Ingen bekreftet produkt for GTIN '+code+'. '+(failure?'Prissøk: '+failure:'Ingen identisk GTIN i søkeresultatet.')+' Du kan søke på produktnavn uten å endre strekkoden.';box.append(note);
            const input=document.createElement('input');input.placeholder='Skriv produktnavn, f.eks. Freia Selskaps Sjokolade';input.setAttribute('aria-label','Produktnavn for nytt søk');box.append(input);
            box.append(btn('🔎 Søk med produktnavn',()=>scannerLookup(code,input.value.trim())));
            return;
          }
        const name=String(source.product_name||source.name||source.title||known?.product_name||known?.name||'Ukjent produkt');
        const size=String(source.weight||source.size||source.package_size||known?.package_size||'');
        const image=safeImage(typeof source.image==='string'?source.image:source.image?.url||source.image?.src||source.image_url||known?.image_url);
        const title=document.createElement('strong');title.textContent=name+(size?' · '+size:'');box.append(title);
        const identity=document.createElement('p');identity.className='muted';identity.textContent='GTIN '+code+' · '+(matches.length?'Bekreftet i Kassalapp-treff':'Kjent fra familiens register');box.append(identity);
        if(image){const img=document.createElement('img');img.src=image;img.alt='Produktbilde';img.style.cssText='width:80px;height:80px;object-fit:contain';box.append(img);}
        const observations=matches.flatMap(entry=>priceCandidates(entry)).filter(x=>allowedStore(x.store));
        const stores=new Map();for(const x of observations){const k=storeKey(x.store);if(!stores.has(k)||x.price<stores.get(k).price)stores.set(k,x);}
        const prices=[...stores.values()].sort((x,y)=>x.price-y.price);
        const best=prices[0]||null;
        const result=document.createElement('p');result.className='muted';
        result.textContent=best?'🏆 Laveste registrerte pris: '+kr(best.price)+' hos '+best.store+' · hentet '+new Date().toLocaleString('nb-NO')+'. Ikke garantert dagspris.':'Ingen sammenlignbar pris fra familiens valgte butikker.';
        box.append(result);
        for(const offer of prices){const line=document.createElement('div');line.className='muted';line.textContent=offer.store+' · '+kr(offer.price)+(offer===best?' 🥇':' · '+kr(offer.price-best.price)+' dyrere');box.append(line);}
        const existing=shopping.find(x=>!x.purchased&&!x.transferred&&validGtin(x.gtin||x.product_ean)===code);
        const add=btn(existing?'➕ Øk antall med 1':'🛒 Legg til handlelisten',()=>run(async()=>{
          if(!confirm((existing?'Øke antall på':'Legge til')+' '+name+'?'))return;
          if(existing)check(await db.from('shopping_items').update({quantity:Number(existing.quantity)+1}).eq('id',existing.id).eq('family_id',family.id));
          else check(await db.from('shopping_items').insert({family_id:family.id,name,quantity:1,unit:'stk',gtin:code,package_size:size||null,price_basis:'package',image_url:image||null,added_by:user.id}));
          await refresh();msg('✅ '+name+' er lagt til handlelisten. Pris og butikk er ikke endret automatisk.');
        }));box.append(add);
        box.append(btn('📷 Skann neste vare',()=>{box.replaceChildren();$('scannerCode').value='';scannerStart();}));
      }catch(e){scannerWorking=false;if(request===scannerRequest)box.textContent='⚠️ Oppslag feilet: '+e.message;}
    }
  let zxingControls=null;
  async function scannerStart(){
    const box=$("scannerResult");box.textContent='Starter kamera ...';
    if(!navigator.mediaDevices?.getUserMedia){box.textContent='Kamera krever HTTPS og tillatelse i Safari. Bruk manuell GTIN hvis kameraet ikke er tilgjengelig.';return;}
    try{
      scannerStop();
      if(!window.ZXing?.BrowserMultiFormatReader)throw Error('Skannerbiblioteket ble ikke lastet. Kontroller internettilkoblingen.');
      const video=$("scannerVideo");video.hidden=false;
      const reader=new ZXing.BrowserMultiFormatReader();
      box.textContent='Hold strekkoden foran kameraet.';
      zxingControls=await reader.decodeFromVideoDevice(undefined,video,(result,error,controls)=>{
        if(result){const code=result.getText();if(scannerValid(code)){
          scannerStop();scannerLookup(code);
        }}
      });
    }catch(e){scannerStop();box.textContent='Kunne ikke starte skanner: '+e.message+'. Skriv GTIN manuelt.';}
  }
  $("scannerStart")?.addEventListener('click',scannerStart);
  $("scannerStop")?.addEventListener('click',scannerStop);
  $("scannerLookup")?.addEventListener('click',()=>scannerLookup());
  $("scannerDetails")?.addEventListener('toggle',e=>{if(!e.target.open)scannerStop();});
  window.addEventListener('pagehide',scannerStop);

})();
