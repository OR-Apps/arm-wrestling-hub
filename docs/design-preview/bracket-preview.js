// A fixed, internally consistent eight-athlete visual fixture, not the production engine.
// No persisted tournament state or remote data is used in this design preview.
const bracketNames = {a:'Alex Morgan',b:'Casey Brooks',c:'Drew Ellis',d:'Jamie Reed',e:'Jordan Lane',f:'Avery Quinn',g:'Taylor Cole',h:'Sam Parker'};
const fixtureMatches = [
  {id:1,stage:'W',round:1,x:24,y:72,p1:'a',p2:'b',winner:'a'},
  {id:2,stage:'W',round:1,x:24,y:132,p1:'c',p2:'d',winner:'c'},
  {id:3,stage:'W',round:1,x:24,y:192,p1:'e',p2:'f',winner:'e'},
  {id:4,stage:'W',round:1,x:24,y:252,p1:'g',p2:'h',winner:'g'},
  {id:5,stage:'W',round:2,x:196,y:102,p1:'a',p2:'c',winner:'a'},
  {id:6,stage:'W',round:2,x:196,y:222,p1:'e',p2:'g',winner:'e'},
  {id:7,stage:'W',round:3,x:368,y:162,p1:'a',p2:'e',winner:'a'},
  {id:8,stage:'L',round:1,x:24,y:390,p1:'b',p2:'d',winner:'b'},
  {id:9,stage:'L',round:1,x:24,y:470,p1:'f',p2:'h',winner:'f'},
  {id:10,stage:'L',round:2,x:196,y:390,p1:'b',p2:'g',winner:'g'},
  {id:11,stage:'L',round:2,x:196,y:470,p1:'f',p2:'c',winner:'c'},
  {id:12,stage:'L',round:3,x:368,y:430,p1:'g',p2:'c',winner:'c'},
  {id:13,stage:'L',round:4,x:540,y:430,p1:'c',p2:'e',winner:'e'},
  {id:14,stage:'GF1',round:1,x:744,y:282,p1:'a',p2:'e',winner:null},
  {id:15,stage:'GF2',round:1,x:916,y:282,p1:null,p2:null,winner:null}
];
const fixtureEdges = [
  [1,5,1,'winner'],[2,5,2,'winner'],[3,6,1,'winner'],[4,6,2,'winner'],[5,7,1,'winner'],[6,7,2,'winner'],
  [1,8,1,'loser'],[2,8,2,'loser'],[3,9,1,'loser'],[4,9,2,'loser'],
  [8,10,1,'winner'],[6,10,2,'loser'],[9,11,1,'winner'],[5,11,2,'loser'],
  [10,12,1,'winner'],[11,12,2,'winner'],[12,13,1,'winner'],[7,13,2,'loser'],
  [7,14,1,'winner'],[13,14,2,'winner'],[14,15,1,'winner'],[14,15,2,'loser']
];
let bracketTrace = null;
const bracketRoot = document.querySelector('#operations-brackets');
bracketRoot.innerHTML = `
  <div class="bracket-toolbar"><div><h2>Division brackets</h2><p>Actual draw positions, clear rounds and both paths to the final.</p></div><div class="bracket-controls"><select id="bracket-division" aria-label="Division"><option>Men Pro · 176 lb</option><option>Men Amateur · 190 lb</option></select><div class="bracket-segment" aria-label="Competing hand"><button data-hand="Right" aria-pressed="true">Right</button><button data-hand="Left" aria-pressed="false">Left</button></div><button class="btn" id="bracket-fullscreen" type="button">Full screen ↗</button></div></div>
  <div class="bracket-summary"><div><strong id="draw-title">Men Pro · 176 lb · Right hand</strong><br><span>8 athletes · Double elimination · Sample draw</span></div><div class="bracket-segment" aria-label="Bracket presentation"><button data-presentation="graph" aria-pressed="true">Bracket</button><button data-presentation="list" aria-pressed="false">Match list</button></div></div>
  <div id="bracket-podium" class="bracket-podium" hidden></div>
  <div class="bracket-options"><label><input id="show-loss-paths" type="checkbox">Show first-loss paths</label><label><input id="reset-scenario" type="checkbox">Preview final-reset scenario</label><label><input id="completed-scenario" type="checkbox">Show completed results</label><button class="small-link" id="clear-bracket-trace" type="button">Clear athlete highlight</button></div>
  <div id="bracket-champion" class="bracket-champion" hidden></div>
  <div id="bracket-graph"><div class="draw-scroll" tabindex="0" role="region" aria-label="Double-elimination draw. Scroll horizontally to view later rounds."><div class="draw-board" id="draw-board"></div></div></div>
  <div id="bracket-list" class="table-scroll" hidden></div>
  <div class="bracket-legend"><div><span><i class="legend-line"></i>Winner advances</span><span><i class="legend-line loss"></i>First loss to losers bracket</span></div><span>Second loss eliminates · Finals may require a reset</span></div>
  <div id="bracket-final-status" class="bracket-final-status" role="status"></div>
  <div class="bracket-selection" id="bracket-selection" role="status">Select any athlete to highlight their route through both brackets.</div>
  <div class="preview-rules-note">Design fixture only. The production draw will preserve seeding, byes, corrections and result history. IFA is a selectable versioned rules reference; this preview is not a rules certification.</div>`;
bracketRoot.classList.add('bracket-workbench');
function bracketSnapshot(){
  const matches=fixtureMatches.map(match=>({...match}));
  if(document.querySelector('#reset-scenario').checked){matches[13].winner='e';matches[14].p1='e';matches[14].p2='a';}
  if(document.querySelector('#completed-scenario').checked){if(document.querySelector('#reset-scenario').checked)matches[14].winner='a';else matches[13].winner='a';}
  return matches;
}
function drawLabel(match){return match.stage==='GF1'?'Grand final':match.stage==='GF2'?'Final reset':(match.stage==='W'?'Winners':'Losers')+' · Round '+match.round;}
function participantFrom(match,kind){if(!match.winner)return null;return kind==='winner'?match.winner:(match.winner===match.p1?match.p2:match.p1);}
function renderBracket(){
  const matches=bracketSnapshot(),reset=document.querySelector('#reset-scenario').checked,completed=document.querySelector('#completed-scenario').checked,showLosses=document.querySelector('#show-loss-paths').checked;
  const byId=new Map(matches.map(match=>[match.id,match]));
  const losses=Object.fromEntries(Object.keys(bracketNames).map(id=>[id,0]));
  const wins=Object.fromEntries(Object.keys(bracketNames).map(id=>[id,0]));
  matches.forEach(match=>{if(match.winner){losses[participantFrom(match,'loser')]++;wins[match.winner]++;}});
  const headers=[['Winners bracket',24,20],['Losers bracket',24,338]];
  let markup=headers.map(([label,x,y],i)=>`<div class="draw-band ${i?'losers':'winners'}" style="left:${x}px;top:${y}px">${label.toUpperCase()}<small>${i?'One loss · Win to stay in':'Undefeated path'}</small></div>`).join('')+'<div class="draw-separator"></div>';
  for(const [x,label] of [[24,'QUARTERFINALS'],[196,'SEMIFINALS'],[368,'WINNERS FINAL']])markup+=`<div class="draw-round-label" style="left:${x}px">${label}</div>`;
  for(const [x,label] of [[24,'ROUND 1'],[196,'ROUND 2'],[368,'SEMIFINAL'],[540,'LOSERS FINAL']])markup+=`<div class="draw-round-label lower" style="left:${x}px">${label}</div>`;
  markup+='<div class="draw-round-label final-label" style="left:744px">GRAND FINAL</div><div class="draw-round-label final-label" style="left:916px">RESET · IF REQUIRED</div>';
  const paths=[];
  for(const [sourceId,destId,slot,kind] of fixtureEdges){
    if(kind==='loser'&&!showLosses&&destId!==15)continue;
    const source=byId.get(sourceId),dest=byId.get(destId),person=participantFrom(source,kind);
    const sourceSlot=person===source.p2?2:1;
    const x1=source.x+148,y1=source.y+11+(sourceSlot-1)*22,x2=dest.x,y2=dest.y+11+(slot-1)*22;
    let mid=(x1+x2)/2;
    if(kind==='loser'&&destId!==15)mid=x1+12+(sourceId%4)*5;
    const trace=bracketTrace&&person===bracketTrace;
    paths.push(`<path class="${kind==='loser'?'loss-edge ':''}${trace?'trace-edge':''}" d="M ${x1} ${y1} H ${mid} V ${y2} H ${x2}" ${destId===15&&!reset?'style="stroke-dasharray:4 5;opacity:.5"':''}/>`);
  }
  const decidingMatch=byId.get(reset?15:14),decidingWinnerRow=decidingMatch.winner===decidingMatch.p2?2:1;
  const terminalY=decidingMatch.y+11+(decidingWinnerRow-1)*22;
  const terminalPath=reset?`M 1064 ${terminalY} H 1082 V 312 H 1100`:`M 892 ${terminalY} H 904 V 350 H 1082 V 312 H 1100`;
  paths.push(`<path class="champion-edge" d="${terminalPath}" ${completed?'':'style="stroke-dasharray:4 5;opacity:.5"'}/>`);
  markup+='<svg class="draw-edges" viewBox="0 0 1280 550" aria-hidden="true">'+paths.join('')+'</svg>';
  for(const match of matches){
    const conditional=match.stage==='GF2'&&!reset,current=!completed&&match.stage===(reset?'GF2':'GF1');
    markup+=`<article class="draw-node ${conditional?'conditional':''} ${current?'current':''} ${bracketTrace&&[match.p1,match.p2].includes(bracketTrace)?'traced':''}" style="left:${match.x}px;top:${match.y}px" data-match="${match.id}" aria-label="Match ${match.id}, ${drawLabel(match)}"><div class="draw-node-meta"><span>M${match.id}</span><span>${conditional?(completed?'Not needed':'Conditional'):match.winner?'':current?'Next match':'Pending'}</span></div>`;
    for(const [index,person] of [match.p1,match.p2].entries()){
      const name=person?bracketNames[person]:index===0?'Winner of grand final':'Loser of grand final';
      const origin=fixtureEdges.find(([,destination,slot])=>destination===match.id&&slot===index+1);
      const provenance=origin?' · '+(origin[3]==='loser'?'Loser':'Winner')+' of M'+origin[0]:'';
      markup+=`<button type="button" class="draw-person ${match.winner===person&&person?'won':''} ${current?'ready':''}" ${person?`data-trace="${person}" title="${name}: ${losses[person]} ${losses[person]===1?'loss':'losses'} in this sample${provenance}"`:'disabled'}>${bracketTrace===person&&person?'<i class="trace-dot"></i>':''}<span>${name}</span><small>${match.winner===person&&person?'✓':current&&person?losses[person]+'L':''}</small></button>`;
    }
    markup+='</article>';
  }
  markup+=`<div class="draw-terminal ${completed?'decided':''}">${completed?'★ Alex Morgan':'Champion pending'}</div>`;
  document.querySelector('#draw-board').innerHTML=markup;
  document.querySelectorAll('[data-trace]').forEach(button=>button.addEventListener('click',()=>{bracketTrace=bracketTrace===button.dataset.trace?null:button.dataset.trace;renderBracket();}));
  document.querySelector('#bracket-selection').textContent=bracketTrace?bracketNames[bracketTrace]+' · '+losses[bracketTrace]+' '+(losses[bracketTrace]===1?'loss':'losses')+' · Highlighted across winners, losers and finals.':'Select any athlete to highlight their route through both brackets.';
  document.querySelector('#bracket-list').innerHTML='<table class="bracket-list"><caption class="match-list-label">Sample match history · '+(completed?'Completed':reset?'Final reset required':'Grand final pending')+'</caption><thead><tr><th>Match</th><th>Stage / round</th><th>Athletes</th><th>Outcome</th></tr></thead><tbody>'+matches.map(match=>`<tr><td>M${match.id}</td><td>${drawLabel(match)}</td><td>${bracketNames[match.p1]||'Winner of grand final'} vs. ${bracketNames[match.p2]||'Loser of grand final'}</td><td>${match.winner?bracketNames[match.winner]+' wins':match.stage==='GF2'&&!reset?(completed?'Not needed':'Only if required'):'Pending'}</td></tr>`).join('')+'</tbody></table>';
  const podium=document.querySelector('#bracket-podium');podium.hidden=!completed;podium.innerHTML='<strong>Top finishers</strong>'+[['a','1st'],['e','2nd'],['c','3rd']].map(([person,place])=>`<div class="podium-chip"><span>${place}</span>${bracketNames[person]}<small>${wins[person]}–${losses[person]}</small></div>`).join('');
  const champion=document.querySelector('#bracket-champion');champion.hidden=!completed;champion.innerHTML='<span>CHAMPION</span><strong>Alex Morgan</strong>';
  document.querySelector('#bracket-final-status').textContent=completed?(reset?'Alex wins the deciding reset. Final standings are complete.':'Alex wins undefeated. A reset is not needed.'):(reset?'Reset required: both finalists have one loss. The next match decides the champion.':'Grand final next: Alex Morgan vs. Jordan Lane. A reset is played only if the one-loss finalist wins.');
}
document.querySelector('#show-loss-paths').addEventListener('change',renderBracket);
document.querySelector('#reset-scenario').addEventListener('change',renderBracket);
document.querySelector('#completed-scenario').addEventListener('change',renderBracket);
document.querySelector('#clear-bracket-trace').addEventListener('click',()=>{bracketTrace=null;renderBracket();});
document.querySelector('#bracket-fullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await bracketRoot.requestFullscreen();}catch{toast('Use the horizontal bracket scroll if full screen is unavailable.');}});
document.querySelectorAll('[data-presentation]').forEach(button=>button.addEventListener('click',()=>{const list=button.dataset.presentation==='list';document.querySelector('#bracket-list').hidden=!list;document.querySelector('#bracket-graph').hidden=list;document.querySelectorAll('[data-presentation]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));}));
function updateDrawTitle(){const hand=document.querySelector('[data-hand][aria-pressed="true"]').dataset.hand;document.querySelector('#draw-title').textContent=document.querySelector('#bracket-division').value+' · '+hand+' hand';}
document.querySelectorAll('[data-hand]').forEach(button=>button.addEventListener('click',()=>{document.querySelectorAll('[data-hand]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));updateDrawTitle();}));
document.querySelector('#bracket-division').addEventListener('change',updateDrawTitle);
renderBracket();
