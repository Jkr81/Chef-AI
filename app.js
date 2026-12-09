const qs = s => document.querySelector(s);
function fit(){ const h=innerHeight, w=innerWidth; const f=Math.min(1,(h-40)/844);
  document.documentElement.style.setProperty('--fit',f);
  document.documentElement.style.setProperty('--fitdemo',Math.min(1.12,(h-40)/844, (w-640)/390)); }
addEventListener('resize',fit); fit();
const qsa = s => [...document.querySelectorAll(s)];
const order = ['splash','home','generate','scan','verify','brew','recipe','chat'];
let current = 'splash';
const state = { chef:null, people:2, timeMins:null, ingredients:[], scanned:false, saved:false, noOven:false };

function go(id, back){
  if(id===current) return;
  const from = qs('#'+current), to = qs('#'+id);
  from.classList.remove('active');
  from.classList.toggle('back', !back);
  to.classList.remove('back');
  if(back){ to.classList.add('back'); void to.offsetWidth; }
  to.classList.add('active'); to.classList.remove('back');
  to.scrollTop = 0;
  current = id;
  qs('#status').classList.toggle('light', id==='splash'||id==='scan');
  if(id==='scan') startScan();
  if(id==='verify') buildVerify();
  if(id==='brew') runBrew();
  if(id==='recipe') buildRecipe();
  if(id==='chat') openChat();
}
document.addEventListener('click', e=>{
  const b = e.target.closest('[data-go]');
  if(b) go(b.dataset.go, b.hasAttribute('data-back'));
});

function toast(t){ const el=qs('#toast'); el.textContent=t; el.classList.add('show'); setTimeout(()=>el.classList.remove('show'),2000); }

/* chips */
qsa('.chips').forEach(g=>g.addEventListener('click',e=>{
  const c=e.target.closest('.chip');
  if(!c || c.id==='customDietBtn' || c.classList.contains('custom-tag')) return;
  if(g.hasAttribute('data-single')) g.querySelectorAll('.chip').forEach(x=>x.classList.remove('on'));
  c.classList.toggle('on', g.hasAttribute('data-single') ? true : !c.classList.contains('on'));
}));

/* Inline morphing Custom dietary restriction pill */
const dietChips = qs('#dietChips');
const customDietBtn = qs('#customDietBtn');

function openCustomDietInput(){
  const wrap = document.createElement('span');
  wrap.className = 'chip-input-pill';
  wrap.innerHTML = `<input type="text" placeholder="e.g. Shellfish…" maxlength="24"><button type="button" aria-label="Cancel">✕</button>`;
  customDietBtn.replaceWith(wrap);

  const inp = wrap.querySelector('input');
  const cancelBtn = wrap.querySelector('button');
  inp.focus();

  const restoreBtn = () => {
    if(wrap.parentNode) wrap.replaceWith(customDietBtn);
  };

  cancelBtn.onclick = restoreBtn;

  inp.addEventListener('keydown', e => {
    if(e.key === 'Escape'){
      restoreBtn();
      return;
    }
    if(e.key === 'Enter'){
      e.preventDefault();
      const raw = inp.value.trim();
      if(!raw){ restoreBtn(); return; }
      const label = formatFoodName(raw);
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'chip on custom-tag';
      pill.innerHTML = `<span>${label}</span><span class="rm-diet" aria-label="Remove">×</span>`;
      pill.onclick = () => pill.remove();
      wrap.replaceWith(pill);
      dietChips.appendChild(customDietBtn);
    }
  });

  inp.addEventListener('blur', () => {
    setTimeout(() => {
      if(document.activeElement !== cancelBtn && wrap.parentNode) restoreBtn();
    }, 120);
  });
}

customDietBtn.onclick = openCustomDietInput;

/* Time chips + custom slider */
const timeSliderBox = qs('#timeSliderBox');
const timeSlider = qs('#timeSlider');
const customTimeVal = qs('#customTimeVal');

qs('#timeChips').addEventListener('click', e => {
  const chip = e.target.closest('.chip');
  if (!chip) return;
  if (chip.hasAttribute('data-custom')) {
    timeSliderBox.classList.add('show');
    state.timeMins = +timeSlider.value;
    customTimeVal.textContent = `${state.timeMins} mins`;
  } else {
    timeSliderBox.classList.remove('show');
    state.timeMins = +chip.dataset.mins;
  }
});

timeSlider.addEventListener('input', () => {
  state.timeMins = +timeSlider.value;
  customTimeVal.textContent = `${state.timeMins} mins`;
});

/* Chef selection + corner info flip */
qs('#chefPick').addEventListener('click', e => {
  const card = e.target.closest('.chef');
  if (!card) return;

  if (e.target.closest('.flip-btn') || e.target.closest('.flip-back')) {
    e.stopPropagation();
    card.classList.toggle('flipped');
    return;
  }

  qsa('#chefPick .chef').forEach(x => x.classList.remove('on'));
  card.classList.add('on');
  state.chef = card.dataset.chef;
});

qs('#minus').onclick=()=>{ state.people=Math.max(1,state.people-1); qs('#ppl').textContent=state.people; };
qs('#plus').onclick=()=>{ state.people=Math.min(8,state.people+1); qs('#ppl').textContent=state.people; };

/* food validation + typo auto-correct + proper casing + emoji matcher */
const nonFoodTerms = [
  'phone','iphone','android','laptop','computer','ipad','tablet','tv','television','camera','charger','cable','battery','headphones','keyboard','mouse','monitor',
  'car','truck','bike','bicycle','bus','train','plane','wheel','tire',
  'shoe','shoes','shirt','pants','jeans','hat','jacket','sock','socks','bag','backpack','wallet','watch','glasses','ring',
  'chair','table','desk','couch','sofa','bed','pillow','blanket','lamp','door','window','wall','floor','key','keys',
  'book','pen','pencil','paper','notebook','scissors','stapler','glue','tape',
  'soap','shampoo','toothpaste','toothbrush','towel','toilet','tissue','detergent','bleach','trash','garbage',
  'hammer','nail','screw','wrench','drill','rock','stone','dirt','grass','plastic','metal','wood','glass','toy','ball'
];

const foodEmojiMap = [
  [['chicken','chicken breast','chicken breasts','chicken thighs','wing','thigh','drumstick'], '🍗'],
  [['turkey'], '🦃'],
  [['beef','ground beef','steak','brisket','ribeye','sirloin','tenderloin','veal','lamb'], '🥩'],
  [['bacon','pancetta'], '🥓'],
  [['pork','pork chops','ham','sausage','chorizo','pepperoni','salami'], '🍖'],
  [['salmon','fish','tuna','cod','tilapia','trout','halibut','anchovy','anchovies','sardine'], '🐟'],
  [['shrimp','prawn'], '🦐'],
  [['crab'], '🦀'],
  [['lobster'], '🦞'],
  [['mussel','clam','oyster','scallop','squid','calamari'], '🦪'],
  [['egg','eggs','egg yolk'], '🥚'],
  [['milk','heavy cream','cream','half and half','buttermilk'], '🥛'],
  [['cheese','mozzarella','cheddar','parmesan','parmigiano','gruyere','feta','brie','swiss','cotija','manchego','ricotta'], '🧀'],
  [['butter','ghee','margarine'], '🧈'],
  [['yogurt','greek yogurt'], '🥣'],
  [['green apple'], '🍏'],
  [['apple'], '🍎'],
  [['banana','plantain'], '🍌'],
  [['lemon','lemon juice'], '🍋'],
  [['lime','lime juice'], '🍋‍🟩'],
  [['orange','tangerine','clementine','mandarin'], '🍊'],
  [['strawberry','strawberries'], '🍓'],
  [['blueberry','blueberries','berry','berries','blackberry','raspberry'], '🫐'],
  [['grape','grapes'], '🍇'],
  [['watermelon'], '🍉'],
  [['pineapple'], '🍍'],
  [['mango'], '🥭'],
  [['peach','nectarine','apricot'], '🍑'],
  [['pear'], '🍐'],
  [['cherry','cherries'], '🍒'],
  [['coconut'], '🥥'],
  [['avocado'], '🥑'],
  [['tomato','tomatoes','tomatillo'], '🍅'],
  [['sweet potato'], '🍠'],
  [['potato','potatoes','yam'], '🥔'],
  [['carrot','carrots'], '🥕'],
  [['corn'], '🌽'],
  [['broccoli'], '🥦'],
  [['lettuce','romaine','spinach','kale','arugula','greens','cabbage','bok choy'], '🥬'],
  [['cucumber','zucchini','courgette','pickle','cornichon'], '🥒'],
  [['bell pepper','pepper','poblano','jalapeno','habanero','serrano','chili','chile'], '🌶️'],
  [['garlic'], '🧄'],
  [['onion','red onion','shallot','leek','scallion','scallions','green onion','chive'], '🧅'],
  [['mushroom','mushrooms','portobello','shiitake','cremini'], '🍄'],
  [['eggplant','aubergine'], '🍆'],
  [['olive','olives','caper','capers'], '🫒'],
  [['bean','beans','black beans','chickpeas','lentils','peas','edamame'], '🫘'],
  [['bread','baguette','roll','toast','bun','ciabatta','sourdough','pita','naan','breadcrumbs','panko','panko breadcrumbs','crouton'], '🍞'],
  [['croissant'], '🥐'],
  [['bagel'], '🥯'],
  [['tortilla','corn tortillas','taco'], '🫓'],
  [['rice','grits','oats','oatmeal','quinoa','barley','couscous'], '🍚'],
  [['pasta','spaghetti','macaroni','penne','linguine','fettuccine','noodle','ramen','udon'], '🍝'],
  [['flour','cornstarch','baking powder','baking soda','yeast'], '🌾'],
  [['honey','maple syrup','agave'], '🍯'],
  [['sugar','brown sugar'], '🍬'],
  [['chocolate','cocoa'], '🍫'],
  [['peanut','almond','walnut','pecan','cashew','pine nuts','pistachio','nuts','sesame','sesame seeds'], '🥜'],
  [['olive oil','canola oil','sesame oil','vegetable oil','oil','vinegar','apple cider vinegar','rice vinegar','red wine vinegar','balsamic vinegar','soy sauce','worcestershire','hot sauce','tabasco','sriracha','gochujang','mustard','dijon mustard','ketchup','mayo','mayonnaise','salsa','pesto'], '🫙'],
  [['basil','parsley','cilantro','thyme','rosemary','oregano','mint','dill','sage','herb'], '🌿'],
  [['salt','black pepper','paprika','cumin','cinnamon','turmeric','ginger','spice','seasoning'], '🧂'],
  [['wine','red wine','white wine','beer','vodka','calvados','brandy','rum','tequila','bourbon'], '🍷'],
  [['stock','chicken stock','broth','water'], '💧'],
  [['tofu'], '🧊']
];

const knownFoods = foodEmojiMap.flatMap(([words]) => words);

function formatFoodName(str){
  const lower = str.toLowerCase().trim().replace(/\s+/g, ' ');
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function levenshtein(a, b){
  const m = Array.from({length: a.length + 1}, (_, i) => [i]);
  for(let j = 1; j <= b.length; j++) m[0][j] = j;
  for(let i = 1; i <= a.length; i++){
    for(let j = 1; j <= b.length; j++){
      m[i][j] = a[i-1] === b[j-1]
        ? m[i-1][j-1]
        : 1 + Math.min(m[i-1][j], m[i][j-1], m[i-1][j-1]);
    }
  }
  return m[a.length][b.length];
}

function resolveFoodInput(raw){
  const clean = raw.toLowerCase().trim().replace(/\s+/g, ' ');
  if(!clean || clean.length < 2 || /^\d+$/.test(clean)) return { ok: false };

  const words = clean.split(/[\s\-_,]+/);
  if(nonFoodTerms.some(bad => clean === bad || words.includes(bad))) return { ok: false };

  // Exact match in food map
  for(const [keywords, emoji] of foodEmojiMap){
    if(keywords.some(k => clean === k || clean.includes(k))){
      return { ok: true, name: formatFoodName(clean), emoji, corrected: false };
    }
  }

  // Fuzzy match for close typos (1-2 character edits)
  let best = null, bestDist = Infinity;
  for(const candidate of knownFoods){
    const maxDist = candidate.length <= 4 ? 1 : 2;
    const d = levenshtein(clean, candidate);
    if(d <= maxDist && d < bestDist){
      bestDist = d;
      best = candidate;
    }
  }

  if(best){
    const entry = foodEmojiMap.find(([keywords]) => keywords.includes(best));
    return { ok: true, name: formatFoodName(best), emoji: entry ? entry[1] : '🥘', corrected: true };
  }

  // Allow unknown foods with neutral pot icon as long as they contain letters
  if(/[a-z]{3,}/.test(clean)){
    return { ok: true, name: formatFoodName(clean), emoji: '🥘', corrected: false };
  }
  return { ok: false };
}

/* ingredients tags */
function renderTags(){
  qs('#tags').innerHTML = state.ingredients.map((x,i)=>`<span class="tag">${x.em} ${x.name}<button data-rm="${i}">×</button></span>`).join('');
  qs('#prefill').classList.toggle('show', state.scanned && state.ingredients.length>0);
}
qs('#tags').addEventListener('click',e=>{ const r=e.target.closest('[data-rm]'); if(r){ state.ingredients.splice(+r.dataset.rm,1); renderTags(); }});
qs('#ingInput').addEventListener('keydown',e=>{
  if(e.key==='Enter' && e.target.value.trim()){
    const val = e.target.value.trim();
    const res = resolveFoodInput(val);
    if(!res.ok){
      toast(`"${val}" isn't a food ingredient`);
      e.target.value='';
      return;
    }
    if(res.corrected) toast(`Fixed typo → ${res.name}`);
    state.ingredients.push({em:res.emoji,name:res.name});
    e.target.value='';
    renderTags();
  }
});

/* Optional 1-click presentation helper: double-click "Ingredients" label to pre-fill exact Milanese inputs */
qs('#generate .label').addEventListener('dblclick', () => {
  const sample = ['Chicken breasts', 'Panko breadcrumbs', 'Flour', 'Egg', 'Arugula', 'Red onion', 'Parmesan', 'Lemon'];
  state.ingredients = sample.map(name => ({ em: resolveFoodInput(name).emoji, name }));
  renderTags();
  qsa('#chefPick .chef').forEach(x => x.classList.remove('on'));
  const bf = qs('#chefPick .chef[data-chef="Bobby Flay"]');
  if(bf){ bf.classList.add('on'); state.chef = 'Bobby Flay'; }
  qsa('#mealChips .chip').forEach((c, i) => c.classList.toggle('on', i === 2));
  qsa('#diffChips .chip').forEach((c, i) => c.classList.toggle('on', i === 0));
  state.people = 2; qs('#ppl').textContent = '2';
  qsa('#timeChips .chip').forEach((c, i) => c.classList.toggle('on', i === 0));
  state.timeMins = 30;
  qsa('#equipChips .chip').forEach((c, i) => c.classList.toggle('on', i === 0));
  toast('Loaded Chicken Milanese test inputs');
});

/* scan */
const detections = [
  {em:'🍗',name:'Chicken breasts',conf:96,x:70,y:330,w:96,h:84},
  {em:'🍞',name:'Panko breadcrumbs',conf:91,x:200,y:300,w:84,h:80},
  {em:'🥬',name:'Arugula',conf:89,x:120,y:440,w:86,h:78},
  {em:'🥚',name:'Eggs',conf:94,x:236,y:420,w:78,h:78},
  {em:'🧀',name:'Parmesan',conf:86,x:64,y:220,w:76,h:76},
  {em:'🍋',name:'Lemon?',conf:58,x:214,y:204,w:80,h:80,low:true},
];
let scanTimers=[];
function startScan(){
  scanTimers.forEach(clearTimeout); scanTimers=[];
  const f=qs('#foods'); f.innerHTML='';
  detections.forEach(d=>{
    f.insertAdjacentHTML('beforeend',`<div class="food" style="left:${d.x+d.w/2-30}px;top:${d.y+d.h/2-36}px">${d.em}</div><div class="det ${d.low?'low':''}" style="left:${d.x}px;top:${d.y}px;width:${d.w}px;height:${d.h}px"><span>${d.name.replace('?','')} ${d.conf}%</span></div>`);
  });
  qs('#scan').classList.add('scanning');
  qs('#scanCount').textContent='Looking for ingredients…';
  const boxes=qsa('#foods .det');
  boxes.forEach((b,i)=>scanTimers.push(setTimeout(()=>{
    b.classList.add('show');
    qs('#scanCount').textContent=`${i+1} ingredient${i?'s':''} detected`+(detections.slice(0,i+1).some(d=>d.low)?' · 1 needs a check':'');
    if(i===boxes.length-1) qs('#scan').classList.remove('scanning');
  },500+i*420)));
}
qs('#nextIng').onclick=()=>{ toast('Point at the next shelf or item'); };
qs('#scanDone').onclick=()=>go('verify');

/* verify */
let vstate=[];
function buildVerify(){
  vstate = detections.map(d=>({...d,name:d.name.replace('?',''),on:!d.low}));
  renderVerify();
}
function renderVerify(){
  qs('#vlist').innerHTML = vstate.map((d,i)=>`<div class="vitem ${d.on?'on':''} ${d.low?'low':''}" data-v="${i}">
    <span class="em">${d.em}</span><span class="nm">${d.name}<small>${d.low?'Not sure, '+d.conf+'% confident. Is this right?':d.conf+'% confident'}</small></span><span class="check">✓</span></div>`).join('');
}
qs('#vlist').addEventListener('click',e=>{ const v=e.target.closest('[data-v]'); if(v){ const d=vstate[+v.dataset.v]; d.on=!d.on; renderVerify(); }});
qs('#verifyContinue').onclick=()=>{
  state.ingredients = vstate.filter(d=>d.on).map(d=>({em:d.em,name:d.name}));
  state.scanned=true; renderTags(); go('generate', true);
};

/* generate — validate all required inputs (dietary restrictions remain optional) */
function validateGenerateInputs(){
  if(!state.ingredients.length) return 'Add or scan at least one ingredient';
  if(!state.chef || !qs('#chefPick .chef.on')) return 'Pick a chef inspiration (or Make Your Own)';
  if(!qs('#mealChips .chip.on')) return 'Select a meal type';
  if(!qs('#diffChips .chip.on')) return 'Select a difficulty level';
  if(!state.people || state.people < 1) return 'Set the number of people';
  if(!qs('#timeChips .chip.on') || !state.timeMins || state.timeMins < 10) return 'Select a cook time';
  if(!qs('#equipChips .chip.on')) return 'Select at least one piece of equipment';
  return null;
}

qs('#generateBtn').onclick=()=>{
  const err = validateGenerateInputs();
  if(err){
    toast(err);
    return;
  }
  go('brew');
};
function runBrew(){
  qs('#brewChef').textContent=state.chef;
  const steps=qsa('#brew .bstep'); steps.forEach(s=>s.classList.remove('done'));
  qsa('#brew .brew-steps')[0].querySelector('.bstep').innerHTML=`<b>✓</b><span>Reading your ${state.ingredients.length} ingredients</span>`;
  const s2=qsa('#brew .bstep');
  s2.forEach((s,i)=>setTimeout(()=>s.classList.add('done'),500+i*600));
  setTimeout(()=>{ if(current==='brew') go('recipe'); }, 3200);
}

/* recipe — exact Colab RAG output: Crispy Chicken Milanese with Lemon-Arugula Salad */
const chefNotes = {
  'Bobby Flay':"<b>Chef's touch:</b> Borrowed from Bobby Flay's <i>Chicken Milanese</i>: pound the breasts to ¼-inch for a lightning-fast sear, then top with bright lemon-dressed arugula so every bite contrasts crunch with acid.",
  'Anthony Bourdain':"<b>Chef's touch:</b> Bourdain-style: keep the breading crisp in shimmering oil and finish with a sharp lemon vinaigrette and shaved Parmesan—no extra fuss.",
  'Gordon Ramsay':"<b>Chef's touch:</b> Gordon Ramsay-style: season the flour dredge well, fry in hot oil until deep golden brown, and dress the peppery arugula right before plating.",
  'Make Your Own':"<b>Freestyle mode:</b> Thin-pounded crispy chicken cutlets topped with a fresh lemon-arugula salad and shaved Parmesan."
};
function frac(x){ const w=Math.floor(x), r=Math.round((x-w)*4); const f=['','¼','½','¾'][r%4]; const W=w+(r===4?1:0); return (W?W+(f?' ':''):'')+f || '¼'; }
function buildRecipe(){
  const note = chefNotes[state.chef] || chefNotes['Bobby Flay'];
  const p = state.people, k = p / 2;
  const diffChip = qs('#diffChips .chip.on');
  const diffLabel = diffChip ? diffChip.textContent.trim() : 'Easy';

  qs('#rTitle').textContent = state.noOven
    ? 'Crispy Chicken Milanese with Lemon-Arugula Salad'
    : 'Crispy Chicken Milanese with Lemon-Arugula Salad';
  qs('#rBadge').textContent = state.chef === 'Make Your Own'
    ? 'Freestyle · Your Recipe'
    : 'Inspired by ' + state.chef;
  qs('#rServ').textContent = p;

  const diffStat = qs('#recipe .stats .stat:nth-child(3) b');
  if(diffStat) diffStat.textContent = diffLabel;

  qs('#rTime').textContent = '25 min';
  qs('#rSub').textContent = 'Pounded ¼-inch thin for a lightning-fast golden sear, topped with a bright lemon-arugula salad and Parmesan.';

  const ings = [
    ['Chicken breasts', `${Math.max(1, Math.round(k * 2))} breasts`],
    ['Panko breadcrumbs', `${frac(k * 0.5)} cup`],
    ['Flour', `${frac(k * 0.25)} cup`],
    ['Egg, beaten', `${Math.max(1, Math.round(k * 1))} large`],
    ['Arugula', `${Math.max(1, Math.round(k * 2))} cups`],
    ['Red onion, thinly sliced', `${frac(k * 0.25)} onion`],
    ['Parmesan, shaved or grated', `${frac(k * 0.25)} cup`],
    ['Lemon (½ juiced, ½ wedges)', `${Math.max(1, Math.round(k * 1))} lemon`],
    ['Olive oil, salt & black pepper', 'pantry'],
  ];
  qs('#rIngs').innerHTML = ings.map(x => `<li><span>${x[0]}</span><span>${x[1]}</span></li>`).join('');

  const steps = [
    '<b>Prep the Chicken:</b> Place chicken breasts between plastic wrap and pound to an even ¼-inch thickness. Season generously with salt and pepper.',
    '<b>Bread the Cutlets:</b> Dredge each breast in flour, dip into beaten egg, and press firmly into panko breadcrumbs until evenly coated.',
    '<b>Sear:</b> Heat 3 tbsp olive oil in a large skillet over medium-high heat until shimmering. Cook 3 minutes per side until deep golden brown and <b>165°F</b> inside; drain briefly on a paper towel.',
    '<b>Prepare the Salad:</b> Whisk 1 tbsp olive oil with the juice of half a lemon, salt, and pepper. Toss the arugula and sliced red onion in the vinaigrette.',
    '<b>Serve:</b> Plate the crispy chicken, top with a mound of dressed arugula, scatter with Parmesan, and serve with remaining lemon wedges.'
  ];
  qs('#rSteps').innerHTML = steps.map((s, i) => `<li><b>${i + 1}</b><span>${s}</span></li>`).join('');
  qs('#rNote').innerHTML = note;

  const safetyNote = qs('#recipe .ai-note span');
  if(safetyNote){
    safetyNote.textContent = 'AI-generated recipe. Cook chicken to 165°F. Contains: wheat (flour, panko), eggs, dairy (Parmesan).';
  }
}
qs('#saveBtn').onclick=()=>{
  if(!state.saved){
    state.saved=true;
    qs('#pastMeals').insertAdjacentHTML('afterbegin',`<div class="meal new"><div class="ph" style="background:#F6D2C2">🍗</div><div class="t">Chicken Milanese<small>${state.chef} style · just now</small></div></div>`);
  }
  toast('Saved to Past Meals'); setTimeout(()=>go('home',true),900);
};
qs('#customizeBtn').onclick=()=>go('chat');

/* chat */
let chatOpened=false;
function addMsg(who, html){
  const m=qs('#msgs');
  m.insertAdjacentHTML('beforeend', who==='bot'
    ? `<div style="align-self:flex-start;max-width:84%"><p class="who">Chef AI</p><div class="msg bot">${html}</div></div>`
    : `<div style="align-self:flex-end;max-width:84%;display:flex;flex-direction:column;align-items:flex-end"><p class="who">Me</p><div class="msg me">${html}</div></div>`);
  m.scrollTop=m.scrollHeight;
}
function openChat(){
  if(chatOpened) return; chatOpened=true;
  addMsg('bot', `Here's your recipe: <b>${qs('#rTitle').textContent}</b> for ${state.people}, ${state.chef} style.<ul><li>¼-inch panko-crusted cutlets</li><li>Lemon-dressed arugula & red onion</li><li>Shaved Parmesan finish</li></ul><p style="margin-top:6px">Would you like to add a dash of smoked paprika or red pepper flakes to the flour dredge for a touch of smoky heat?</p>`);
}
const replies = [
  {k:['oven'], r:()=>{ state.noOven=true; buildRecipe(); return `Good news—this recipe is already <b>100% stovetop</b>! You pan-sear the pounded cutlets in olive oil for 3 minutes per side with no oven needed.<p class="mini">✓ Stovetop-ready · 25 min total</p>`; }},
  {k:['dairy'], r:()=>`Skip the shaved Parmesan or swap in a dairy-free hard cheese alternative—the bright lemon-olive oil arugula vinaigrette still gives plenty of punch. <p class="mini">✓ Allergen note updated</p>`},
  {k:['spic','hot','paprika','flake'], r:()=>`Add ½ tsp smoked paprika and a pinch of red pepper flakes right into the flour dredge for ${state.chef}'s signature smoky heat.<p class="mini">✓ Spice adjustment noted</p>`},
  {k:['bread','crumb','panko','instead'], r:()=>`Crushed crackers, regular breadcrumbs, or crushed cornflakes all work. For gluten-free, use gluten-free panko and gluten-free flour.`},
];
function botReply(q){
  const m=qs('#msgs');
  m.insertAdjacentHTML('beforeend','<div class="msg bot typing" id="typing"><i></i><i></i><i></i></div>'); m.scrollTop=m.scrollHeight;
  setTimeout(()=>{
    qs('#typing')?.remove();
    const hit=replies.find(x=>x.k.some(k=>q.toLowerCase().includes(k)));
    addMsg('bot', hit?hit.r():`Good question. I'd adjust the recipe for that. (This prototype mirrors our Colab RAG output; the full version sends follow-ups to Gemini.)`);
  },1400);
}
function send(q){ if(!q.trim()) return; addMsg('me', q); qs('#chatInput').value=''; botReply(q); }
qs('#quick').addEventListener('click',e=>{ const c=e.target.closest('[data-q]'); if(c) send(c.dataset.q); });
qs('#sendBtn').onclick=()=>send(qs('#chatInput').value);
qs('#chatInput').addEventListener('keydown',e=>{ if(e.key==='Enter') send(e.target.value); });

/* ---------- auto demo ---------- */
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const caps=[
  ['Launch','A friendly entry point','Chef AI opens with a clear signifier: one Start button and a chef mascot that sets the tone.'],
  ['Main page','Start a meal or revisit one','The home screen shows Generate Meal, past meals and chefs to draw inspiration from.'],
  ['Generate Meal','Tell the AI what you have','Users type ingredients or tap the camera, pick a chef, and set meal type, difficulty, servings, diet and equipment.'],
  ['Image recognition','Scan the fridge or pantry','Computer vision detects ingredients and shows a confidence score for each one. Low-confidence items are flagged instead of guessed.'],
  ['Human in the loop','Verify before generating','Users confirm or fix what the AI saw. This handles exceptions before they turn into a bad recipe.'],
  ['Generate','Preferences pre-filled','Confirmed ingredients drop back into the form automatically. Pick a chef and hit Generate.'],
  ['LLM / RAG','Brewing up your recipe','The model draws on curated recipe sources and the chef\'s style. Progress steps give feedback while it works.'],
  ['Result','A recipe tailored to you','Cook time, scaled measurements, steps, a chef\'s touch, and an AI disclosure with allergen and food-safety notes.'],
  ['Chatbot','Refine it in conversation','"Make it spicier." The chatbot adapts the dredge to match the chef\'s style.'],
  ['Save','Back to the main page','The meal is saved to Past Meals so it can be cooked again.'],
];
function setCap(i){
  const c=caps[i]; const el=qs('#cap');
  el.classList.remove('anim'); void el.offsetWidth; el.classList.add('anim');
  el.innerHTML=`<p class="n">${String(i+1).padStart(2,'0')} · ${c[0]}</p><h2>${c[1]}</h2><p>${c[2]}</p>`;
  qsa('#prog i').forEach((p,j)=>p.classList.toggle('on',j<=i));
}
const cur=qs('#cursor');
async function tap(sel, wait=650){
  const el=typeof sel==='string'?qs(sel):sel;
  el.scrollIntoView({block:'nearest'}); await sleep(250);
  const r=el.getBoundingClientRect();
  cur.style.left=(r.left+r.width/2)+'px'; cur.style.top=(r.top+r.height/2)+'px';
  await sleep(600);
  cur.classList.remove('tap'); void cur.offsetWidth; cur.classList.add('tap');
  el.click(); await sleep(wait);
}
async function scrollScreen(id, to, ms=1200){
  const s=qs('#'+id); const start=s.scrollTop; const end= to==='bottom'? s.scrollHeight : to; const t0=performance.now();
  return new Promise(res=>{ (function f(t){ const k=Math.min(1,(t-t0)/ms); const e=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2; s.scrollTop=start+(end-start)*e; k<1?requestAnimationFrame(f):res(); })(t0); });
}
async function typeInto(sel, text){
  const el=qs(sel); for(const ch of text){ el.value+=ch; await sleep(55); }
}
async function demo(){
  document.body.classList.add('demo');
  qs('#prog').innerHTML=caps.map(()=>'<i></i>').join('');
  cur.style.left='75vw'; cur.style.top='80vh';
  await sleep(600);
  setCap(0); await sleep(2600);
  await tap('#startBtn', 400);
  setCap(1); await sleep(2800);
  await tap('#genMealBtn', 500);
  setCap(2); await sleep(1800);
  await tap('#camBtn', 300);
  setCap(3); await sleep(4400);
  await tap('#scanDone', 500);
  setCap(4); await sleep(1500);
  await tap('#vlist .vitem.low', 900);
  await tap('#verifyContinue', 500);
  setCap(5); await sleep(1200);
  await tap('#chefPick .chef[data-chef="Bobby Flay"]', 500);
  await scrollScreen('generate', 330, 1100);
  await tap('#mealChips .chip:nth-child(3)', 250);
  await tap('#diffChips .chip:nth-child(1)', 250);
  await tap('#timeChips .chip:nth-child(1)', 250);
  await scrollScreen('generate','bottom',1000);
  await tap('#equipChips .chip:nth-child(1)', 200);
  await tap('#generateBtn', 200);
  setCap(6); await sleep(3400);
  setCap(7); await sleep(1500);
  await scrollScreen('recipe', 560, 2200); await sleep(1200);
  await scrollScreen('recipe','bottom',1600); await sleep(1000);
  await tap('#customizeBtn', 1400);
  setCap(8);
  await tap('#chatInput', 200);
  await typeInto('#chatInput', "Make it spicier");
  await sleep(300);
  await tap('#sendBtn', 3600);
  await tap('#chat .topbar .iconbtn', 800);
  await scrollScreen('recipe', 520, 1400); await sleep(1800);
  setCap(9);
  await scrollScreen('recipe','bottom',900);
  await tap('#saveBtn', 2400);
  await sleep(1500);
  window.__demoDone=true;
}

if(location.hash==='#demo' || new URLSearchParams(location.search).has('demo')) window.addEventListener('load',()=>setTimeout(demo,300));

/* Past meals horizontal scroll buttons */
qs('#pastLeft').onclick = () => qs('#pastMeals').scrollBy({ left: -150, behavior: 'smooth' });
qs('#pastRight').onclick = () => qs('#pastMeals').scrollBy({ left: 150, behavior: 'smooth' });