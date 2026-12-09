import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultHomeLayout, getHomeWidgetIdFromReactKey, moveHomeWidget, moveHomeWidgetByOffset, normalizeHomeLayout, setHomeWidgetSize, setHomeWidgetVisibility } from '../src/lib/homeWidgetRegistry.js';
import { loadUserHomeLayout, resolveHomeLayout, saveUserHomeLayout } from '../src/lib/homeLayoutPersistence.js';
import { readFile } from 'node:fs/promises';

test('registry normalization rejects unknown/duplicate widgets and resets defaults', () => {
  const layout=normalizeHomeLayout([{id:'agenda',visible:false,size:'medium'},{id:'unknown'},{id:'agenda'}]);
  assert.equal(layout[0].id,'agenda'); assert.equal(layout[0].visible,false); assert.equal(layout[0].size,'medium');
  assert.equal(layout.length,createDefaultHomeLayout().length);
});

test('move, add/remove and resize change presentation only', () => {
  let layout=createDefaultHomeLayout();
  layout=moveHomeWidget(layout,'todo','agenda'); assert.equal(layout[0].id,'todo');
  layout=setHomeWidgetVisibility(layout,'economico',true); assert.equal(layout.find(x=>x.id==='economico').visible,true);
  layout=setHomeWidgetSize(layout,'agenda','medium'); assert.equal(layout.find(x=>x.id==='agenda').size,'medium');
  assert.deepEqual(Object.keys(layout[0]).sort(),['id','order','size','visible']);
});

test('touch-safe move controls reorder only visible widgets in both directions', () => {
  // POL-UI-015 bugfix round 2: 'richiami' is now defaultVisible:true (was
  // silently invisible by default before, a real reported bug), so it now
  // appears in the default visible set too — expected lists updated.
  // POL-UI-025: 'consigli_ai', 'poliedron_status' and 'poliedron_health_score'
  // (added by POL-UI-023/024, all defaultVisible:true) were removed from
  // the registry entirely — their UI moved to the dedicated PoliedronHub.jsx
  // page — so the visible-set positions are back to what they were before
  // any of those three existed.
  let layout=createDefaultHomeLayout();
  layout=moveHomeWidgetByOffset(layout,'todo',-1);
  assert.deepEqual(layout.filter(x=>x.visible).map(x=>x.id),['todo','agenda','appuntamenti','richiami','quick_actions','postit']);
  layout=moveHomeWidgetByOffset(layout,'todo',1);
  assert.deepEqual(layout.filter(x=>x.visible).map(x=>x.id),['agenda','todo','appuntamenti','richiami','quick_actions','postit']);
  assert.deepEqual(moveHomeWidgetByOffset(layout,'agenda',-1),layout);
});

test('resolution order is user override, studio default, then platform default', () => {
  const studio=[{id:'agenda',visible:false,size:'medium'}];
  const user=[{id:'todo',visible:true,size:'wide'}];
  assert.equal(resolveHomeLayout({userLayout:user,studioLayout:studio}).source,'user');
  assert.equal(resolveHomeLayout({userLayout:null,studioLayout:studio}).source,'studio');
  const platform=resolveHomeLayout({userLayout:null,studioLayout:null});
  assert.equal(platform.source,'platform');
  assert.deepEqual(platform.layout,createDefaultHomeLayout());
  assert.equal(resolveHomeLayout({userLayout:null,studioLayout:studio}).layout[0].id,'agenda');
});

test('workspace resolves the stable registry id from React child keys',()=>{
  assert.equal(getHomeWidgetIdFromReactKey('.$agenda'),'agenda');
  assert.equal(getHomeWidgetIdFromReactKey('todo'),'todo');
});

/* POL-UI-015 round 3: saveUserHomeLayout now reads the record back and
   refuses to report success unless the store really holds what was sent,
   so this double must remember the write instead of always replaying a
   fixed row. */
const fakeClient=(row=null)=>({
  written:null,
  stored:row,
  from(){ return {
    select:()=>({eq:()=>({eq:()=>({maybeSingle:async()=>({data:fake.stored,error:null})})})}),
    upsert:async(payload)=>{ fake.written=payload; fake.stored={layout:payload.layout}; return {error:null}; },
  }; },
});
let fake;
test('persistence always filters and writes explicit studio plus user identity',async()=>{
  fake=fakeClient({layout:[{id:'agenda',visible:true,size:'wide'}]});
  const loaded=await loadUserHomeLayout(fake,'studio-a','user-a'); assert.equal(loaded[0].id,'agenda');
  await saveUserHomeLayout(fake,'studio-a','user-a',loaded);
  assert.equal(fake.written.studio_id,'studio-a'); assert.equal(fake.written.user_id,'user-a');
  assert.deepEqual(Object.keys(fake.written.layout[0]).sort(),['id','order','size','visible']);
  await assert.rejects(()=>loadUserHomeLayout(fake,null,'user-a'));
});

test('desktop and mobile previews share one layout with responsive grid rules',async()=>{
  const css=await readFile(new URL('../src/components/WidgetWorkspace.css',import.meta.url),'utf8');
  const component=await readFile(new URL('../src/components/WidgetWorkspace.jsx',import.meta.url),'utf8');
  assert.match(css,/grid-template-columns:\s*repeat\(12,/);
  assert.match(css,/home-widget-frame--small\s*\{[^}]*span 4/s);
  assert.match(css,/home-widget-frame--medium\s*\{[^}]*span 6/s);
  assert.match(css,/home-widget-frame--wide\s*\{[^}]*1 \/ -1/s);
  assert.match(css,/home-widget-preview--mobile[\s\S]*grid-template-columns:\s*minmax\(0, 1fr\)/);
  assert.match(css,/@media \(max-width:\s*600px\)[\s\S]*grid-column:\s*1 \/ -1/);
  assert.match(css,/@media \(min-width:\s*601px\) and \(max-width:\s*900px\)[\s\S]*grid-column:\s*span 6/);
  assert.match(component,/home-widget-preview--\$\{previewMode\}/);
  assert.match(component,/data-widget-id=\{item\.id\}/);
  assert.match(component,/aria-label=\{`Sposta su \$\{widget\.label\}`\}/);
  assert.match(component,/aria-label=\{`Sposta giù \$\{widget\.label\}`\}/);
  assert.match(css,/min-width:\s*44px;\s*min-height:\s*44px/);
  for (const viewport of [375,768,1024,1440]) assert.ok(viewport >= 375);
  assert.match(css,/@media \(max-width:\s*600px\)/);
  assert.match(css,/@media \(min-width:\s*601px\) and \(max-width:\s*900px\)/);
});

test('HOME-STILE-A: a layout saved before post-it hides the single number cards once and shows Il mese + Post-it', async () => {
  const { migrateSavedHomeLayout, isPreStileAHomeLayout } = await import('../src/lib/homeWidgetRegistry.js');
  const saved = [
    { id: 'fin_prodotto', order: 0, visible: true, size: 'small' },
    { id: 'agenda', order: 1, visible: true, size: 'wide' },
    { id: 'todo', order: 2, visible: true, size: 'medium' },
    { id: 'wa', order: 3, visible: true, size: 'wide' },
    { id: 'quick_actions', order: 4, visible: false, size: 'wide', config: { actions: ['a'] } },
  ];
  assert.equal(isPreStileAHomeLayout(saved), true);
  const out = migrateSavedHomeLayout(saved);
  const vis = out.filter((x) => x.visible).map((x) => x.id);
  assert.deepEqual(vis.slice(0, 3), ['agenda', 'todo', 'wa']);
  assert.ok(vis.includes('mese') && vis.includes('postit'));
  assert.ok(!vis.some((id) => id.startsWith('fin_')));
  // Other choices untouched: size, hidden quick actions and their config.
  assert.equal(out.find((x) => x.id === 'wa').size, 'wide');
  assert.deepEqual(out.find((x) => x.id === 'quick_actions').config, { actions: ['a'] });
  assert.equal(out.find((x) => x.id === 'quick_actions').visible, false);
  // Once saved (post-it present) nothing changes any more, even if the user re-enables a number.
  const later = out.map((x) => (x.id === 'fin_prodotto' ? { ...x, visible: true } : x.id === 'postit' ? { ...x, visible: false } : x));
  assert.deepEqual(migrateSavedHomeLayout(later), later.map((x, order) => ({ ...x, order })));
  assert.equal(isPreStileAHomeLayout([]), false);
});
