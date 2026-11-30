const tip = document.createElement("div");
tip.className = "tip";
tip.hidden = true;
document.body.append(tip);

function showTip(event, text) {
  tip.textContent = text;
  tip.hidden = false;
  const gap = 14;
  tip.style.left = Math.min(event.clientX + gap, window.innerWidth - tip.offsetWidth - 8) + "px";
  tip.style.top = Math.max(8, event.clientY - tip.offsetHeight - gap) + "px";
}

window.addEventListener("scroll", () => { tip.hidden = true; }, {passive:true, capture:true});

function hover(element, finder) {
  element.addEventListener("pointermove", event => {
    const box = element.getBoundingClientRect();
    const text = finder(event.clientX - box.left, event.clientY - box.top, event);
    if (text) showTip(event, text);
    else tip.hidden = true;
  });
  element.addEventListener("pointerleave", () => { tip.hidden = true; });
}

// Rounds an axis maximum up so that all four tick labels are readable numbers.
function niceMax(value) {
  const raw = Math.max(value, 1) / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(factor => factor * power >= raw) * power;
  return step * 4;
}

function fixed(value, digits = 1) {
  return value.toLocaleString("en", {maximumFractionDigits:digits});
}

let scatterDots = [];
const tweens = {};
const periods = [["Night",0,"#5b5ea6"],["Morning",6,"#b74920"],["Afternoon",12,"#9a7300"],["Evening",18,"#00695d"]];
const clockLabel = hour => String(hour).padStart(2,"0") + ":00";

// Calls paint(0..1) on successive frames. A new call for the same key replaces the old one.
function tween(key, paint) {
  cancelAnimationFrame(tweens[key]);
  if (reducedMotion.matches) { paint(1); return; }
  const began = performance.now();
  const duration = moveTime;
  const tick = now => {
    const part = Math.min(1, Math.max(0, (now-began)/duration));
    paint(part < .5 ? 2*part*part : 1 - (2-2*part)**2/2);
    if (part < 1) tweens[key] = requestAnimationFrame(tick);
  };
  paint(0);
  tweens[key] = requestAnimationFrame(tick);
}
const mix = (from,to,part) => from + (to-from)*part;

function sizeCanvas(element) {
  const context = element.getContext("2d");
  const width = element.clientWidth;
  const height = element.clientHeight;
  const ratio = window.devicePixelRatio || 1;
  if (element.width !== Math.round(width*ratio) || element.height !== Math.round(height*ratio)) {
    element.width = Math.round(width*ratio);
    element.height = Math.round(height*ratio);
  }
  context.setTransform(ratio,0,0,ratio,0,0);
  context.clearRect(0,0,width,height);
  context.font = "12px system-ui";
  context.fillStyle = "#496461";
  context.strokeStyle = "#d7e4df";
  context.lineWidth = 1;
  return {context,width,height};
}

// Highest mean hourly value in any month, so every chart keeps one scale.
function hourlyCeiling() {
  return Object.values(hourly.buckets).flatMap(days => Object.values(days)).flat()
    .reduce((top,[sum,n]) => n ? Math.max(top,sum/n) : top, 1);
}

function drawHeatmap(month, active) {
  const details = hourly.buckets[month] ?? {};
  const max = hourlyCeiling();
  const heat = byId("bike-heat");
  // Cells are reused between months so that their colors can fade.
  if (heat.dataset.key !== active.join()) {
    heat.dataset.key = active.join();
    const header = document.createElement("tr");
    header.append(document.createElement("th"));
    for (let hour=0; hour<24; hour++) {
      const cell = document.createElement("th");
      cell.scope = "col";
      cell.textContent = String(hour).padStart(2,"0");
      header.append(cell);
    }
    heat.replaceChildren(header, ...active.map(day => {
      const line = document.createElement("tr");
      const label = document.createElement("th");
      label.scope = "row";
      label.textContent = day;
      line.append(label, ...Array.from({length:24}, () => document.createElement("td")));
      return line;
    }));
  }
  active.forEach((day,at) => {
    const cells = heat.querySelectorAll("tr")[at+1].querySelectorAll("td");
    cells.forEach((cell,hour) => {
      const [sum,n] = details[day]?.[hour] ?? [0,0];
      const value = n ? sum/n : 0;
      cell.textContent = n ? fixed(value,0) : "–";
      cell.title = day + " at " + clockLabel(hour) + " · " + (n ? fixed(value) + " rentals per observed hour" : "No observations");
      cell.style.backgroundColor = n ? "color-mix(in srgb, #00695d " + (12 + 85*value/max) + "%, white)" : "";
      cell.style.color = value/max > .52 ? "white" : "";
    });
  });
}

function drawRace(month, active) {
  const details = hourly.buckets[month] ?? {};
  const max = hourlyCeiling();
  const values = Array.from({length:24}, (_,hour) => {
    let sum = 0, n = 0;
    for (const day of active) {
      sum += details[day]?.[hour]?.[0] ?? 0;
      n += details[day]?.[hour]?.[1] ?? 0;
    }
    return n ? sum/n : 0;
  });
  const race = byId("race");
  if (!race.children.length) {
    byId("race-legend").replaceChildren(...periods.map(([name,,shade]) => {
      const label = document.createElement("span");
      const dot = document.createElement("span");
      dot.className = "dot";
      dot.style.background = shade;
      label.append(dot,name);
      return label;
    }));
    race.replaceChildren(...values.map((_,hour) => {
      const row = document.createElement("div");
      row.className = "race-row";
      row.setAttribute("role","listitem");
      row.innerHTML = '<span></span><span class="race-track"><span class="race-fill"></span></span><span class="race-value"></span>';
      row.firstChild.textContent = clockLabel(hour);
      row.querySelector(".race-fill").style.background = periods[Math.floor(hour/6)][2];
      row.querySelector(".race-fill").style.width = "0";
      row.style.opacity = 0;
      return row;
    }));
    race.offsetWidth;
  }
  const order = values.map((value,hour) => [value,hour]).sort((a,b) => b[0]-a[0]);
  order.forEach(([value,hour],rank) => {
    const row = race.children[hour];
    const shown = rank < 8 && value > 0;
    row.style.transform = "translateY(" + Math.min(rank,8)*100 + "%)";
    row.style.opacity = shown ? 1 : 0;
    row.setAttribute("aria-hidden", String(!shown));
    row.querySelector(".race-fill").style.width = value/max*100 + "%";
    row.querySelector(".race-value").textContent = fixed(value,0);
  });
}

let profileNow = {};
let profileArea = null;
function drawProfile(month, active) {
  const details = hourly.buckets[month] ?? {};
  const goal = Object.fromEntries(active.map(day => [day, Array.from({length:24}, (_,hour) => {
    const [sum,n] = details[day]?.[hour] ?? [0,0];
    return n ? sum/n : 0;
  })]));
  const from = profileNow;
  const element = byId("bike-profile");
  const limit = niceMax(hourlyCeiling());
  tween("profile", part => {
    const {context,width,height} = sizeCanvas(element);
    const left = 48, right = width-14, top = 24, bottom = height-34;
    const x = hour => left + hour*(right-left)/23;
    const y = value => bottom - value/limit*(bottom-top);
    profileArea = {left,right};
    context.textAlign = "right";
    for (let tick=0; tick<=4; tick++) {
      const value = limit*tick/4;
      context.beginPath();
      context.moveTo(left,y(value));
      context.lineTo(right,y(value));
      context.stroke();
      context.fillText(fixed(value,0),left-7,y(value)+4);
    }
    context.textAlign = "center";
    for (let hour=0; hour<24; hour+=4) context.fillText(clockLabel(hour),x(hour),bottom+18);
    context.textAlign = "left";
    context.fillText(formatMonth(month),left,13);
    profileNow = {};
    for (const day of active) {
      const line = goal[day].map((value,hour) => mix(from[day]?.[hour] ?? 0, value, part));
      profileNow[day] = line;
      context.beginPath();
      line.forEach((value,hour) => context[hour ? "lineTo" : "moveTo"](x(hour),y(value)));
      context.strokeStyle = color(day);
      context.lineWidth = 2.5;
      context.stroke();
      context.lineTo(x(23),bottom);
      context.lineTo(x(0),bottom);
      context.closePath();
      context.fillStyle = color(day);
      context.globalAlpha = .16;
      context.fill();
      context.globalAlpha = 1;
    }
  });
  element.setAttribute("aria-label", "Mean rentals by hour of day in " + formatMonth(month));
}

function profileTip(px) {
  if (!profileArea) return null;
  const hour = Math.min(23, Math.max(0, Math.round((px-profileArea.left)/(profileArea.right-profileArea.left)*23)));
  return [clockLabel(hour), ...Object.entries(profileNow).map(([day,line]) => day + ": " + fixed(line[hour],0) + " rentals")].join("\n");
}

function scatterTip(px, py) {
  let best = null;
  let distance = 100;
  for (const dot of scatterDots) {
    const gap = (dot.px-px)**2 + (dot.py-py)**2;
    if (gap < distance) { best = dot; distance = gap; }
  }
  return best && best.day + " hour\n" + fixed(best.temp) + " °C\n" + fixed(best.count,0) + " rentals";
}

let scatterNow = {};
function drawScatter(month, active) {
  const monthPoints = hourly.points[month] ?? {};
  const all = Object.values(hourly.points).flatMap(days => Object.values(days).flat());
  const minTemp = Math.floor(all.reduce((low,[t]) => Math.min(low,t),Infinity)/5)*5;
  const maxTemp = minTemp + niceMax(all.reduce((high,[t]) => Math.max(high,t),-Infinity) - minTemp);
  const maxCount = niceMax(all.reduce((top,[,n]) => Math.max(top,n),0));
  const from = scatterNow;
  const element = byId("bike-scatter");
  const total = active.reduce((sum,day) => sum + (monthPoints[day]?.length ?? 0), 0);
  tween("scatter", part => {
    const {context,width,height} = sizeCanvas(element);
    const left = 56, right = width-18, top = 28, bottom = height-42;
    const x = temp => left + (temp-minTemp)/(maxTemp-minTemp)*(right-left);
    const y = count => bottom - count/maxCount*(bottom-top);
    context.textAlign = "left";
    context.fillText("Hourly rentals · " + formatMonth(month),left,15);
    for (let tick=0; tick<=4; tick++) {
      const value = maxCount*tick/4;
      context.beginPath();
      context.moveTo(left,y(value));
      context.lineTo(right,y(value));
      context.stroke();
      context.textAlign = "right";
      context.fillText(fixed(value,0),left-7,y(value)+4);
      context.textAlign = "center";
      context.fillText(fixed(minTemp + (maxTemp-minTemp)*tick/4) + "°",x(minTemp + (maxTemp-minTemp)*tick/4),bottom+16);
    }
    context.fillText("Air temperature (°C)",(left+right)/2,height-5);
    scatterDots = [];
    scatterNow = {};
    for (const day of active) {
      // Dots glide from the previous month; extra dots rise from the baseline.
      const before = from[day] ?? [];
      scatterNow[day] = (monthPoints[day] ?? []).map(([temp,count],i) => {
        const [oldTemp,oldCount] = before[i] ?? [temp,0];
        return [mix(oldTemp,temp,part), mix(oldCount,count,part)];
      });
      context.fillStyle = color(day);
      context.globalAlpha = .55;
      scatterNow[day].forEach(([temp,count],i) => {
        context.beginPath();
        context.arc(x(temp),y(count),3,0,2*Math.PI);
        context.fill();
        const [realTemp,realCount] = monthPoints[day][i];
        scatterDots.push({px:x(temp),py:y(count),temp:realTemp,count:realCount,day});
      });
      context.globalAlpha = 1;
    }
    if (!total) {
      context.fillStyle = "#496461";
      context.textAlign = "left";
      context.fillText("No temperature observations for this selection.",left+10,top+20);
    }
  });
  element.setAttribute("aria-label", total + " hourly readings of temperature and rentals in " + formatMonth(month));
}

function drawBikeExtras(row, active) {
  drawHeatmap(row.month, active);
  drawRace(row.month, active);
  drawProfile(row.month, active);
  drawScatter(row.month, active);
}
