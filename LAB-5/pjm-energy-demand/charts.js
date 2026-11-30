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

const monthNames = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function canvasSpace(id) {
  const canvas = byId(id);
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const chart = canvas.getContext("2d");
  chart.scale(ratio,ratio);
  chart.font = "12px system-ui";
  return {canvas,chart,width,height};
}

function demandAxes(space, maximum) {
  const {chart,width,height} = space;
  const left = 62, right = width-19, top = 15, bottom = height-32;
  const y = value => bottom-value/maximum*(bottom-top);
  chart.strokeStyle = "#dfd5e6";
  chart.fillStyle = "#5b4e66";
  chart.textAlign = "right";
  for (let tick=0; tick<=4; tick++) {
    const value = maximum*tick/4;
    chart.beginPath();
    chart.moveTo(left,y(value));
    chart.lineTo(right,y(value));
    chart.stroke();
    chart.fillText(number.format(value),left-8,y(value)+4);
  }
  chart.textAlign = "center";
  return {left,right,top,bottom,y};
}

function energyExtraRegion(active) {
  return active.includes(byId("detail-region").value) ? byId("detail-region").value : active[0];
}

let lastEnergyOverview = "";
function drawEnergyExtras(row, active) {
  const region = energyExtraRegion(active);
  const regionPicker = byId("detail-region");
  if (regionPicker.options.length !== active.length ||
      active.some((name,at) => regionPicker.options[at]?.value !== name)) {
    regionPicker.replaceChildren(...active.map(name => new Option(name,name)));
  }
  regionPicker.value = region;
  const yearRows = new Map();
  for (const {month,values} of rows) {
    const [year,position] = month.split("-");
    if (!yearRows.has(year)) yearRows.set(year,Array(12).fill(null));
    yearRows.get(year)[Number(position)-1] = values[region] ?? null;
  }
  const key = region + ":" + rows.length;
  if (lastEnergyOverview !== key) {
    lastEnergyOverview = key;
    const header = document.createElement("tr");
    header.append(document.createElement("th"));
    for (const month of monthNames) {
      const cell = document.createElement("th");
      cell.scope = "col";
      cell.textContent = month;
      header.append(cell);
    }
    const values = rows.map(row => row.values[region]).filter(Number.isFinite);
    const low = Math.min(...values);
    const high = Math.max(...values);
    const body = Array.from(yearRows, ([year,months]) => {
      const line = document.createElement("tr");
      const label = document.createElement("th");
      label.scope = "row";
      label.textContent = year;
      line.append(label);
      for (const [at,value] of months.entries()) {
        const cell = document.createElement("td");
        cell.dataset.month = year + "-" + String(at+1).padStart(2,"0");
        cell.textContent = value === null ? "–" : number.format(Math.round(value));
        cell.title = monthNames[at] + " " + year + (value === null ? " · no data" : " · " + formatValue(value));
        if (value !== null) {
          const shade = (value-low)/Math.max(1,high-low);
          cell.style.background = "color-mix(in srgb, #7738a6 " + (12+70*shade) + "%, #faf5fd)";
          cell.style.color = shade > .65 ? "#fff" : "#271a35";
        }
        line.append(cell);
      }
      return line;
    });
    byId("energy-heat").replaceChildren(header,...body);
  }
  for (const cell of byId("energy-heat").querySelectorAll("td")) {
    cell.classList.toggle("current",cell.dataset.month === row.month);
  }
  byId("energy-heat").setAttribute("aria-label",region + " monthly average demand in MW by year");
  drawSeasonal(yearRows,row.month,region);
  drawBoxes(region,row.month);
}

function drawSeasonal(yearRows, month, region) {
  const space = canvasSpace("seasonal");
  const {chart,canvas,width} = space;
  const max = Math.max(1,...Array.from(yearRows.values()).flat().filter(Number.isFinite));
  const {left,right,bottom,y} = demandAxes(space,niceMax(max));
  const x = at => left + at*(right-left)/11;
  const selectedYear = month.slice(0,4);
  for (let at=0; at<12; at++) {
    if (width > 510 || at % 2 === 0 || at === 11) chart.fillText(monthNames[at],x(at),bottom+20);
  }
  const order = [...yearRows.keys()].filter(year => year !== selectedYear).concat(selectedYear);
  for (const year of order) {
    chart.strokeStyle = year === selectedYear ? "#7738a6" : "#aa94b7";
    chart.fillStyle = chart.strokeStyle;
    chart.lineWidth = year === selectedYear ? 2.6 : 1.2;
    chart.beginPath();
    let connected = false;
    yearRows.get(year).forEach((value,at) => {
      if (value === null) { connected = false; return; }
      if (connected) chart.lineTo(x(at),y(value));
      else chart.moveTo(x(at),y(value));
      connected = true;
    });
    chart.stroke();
    if (year === selectedYear) {
      const at = Number(month.slice(5))-1;
      const value = yearRows.get(year)[at];
      if (value !== null) {
        chart.beginPath();
        chart.arc(x(at),y(value),4,0,2*Math.PI);
        chart.fill();
      }
    }
  }
  byId("seasonal-note").textContent = selectedYear + " is highlighted. Other years use lighter lines.";
  canvas.setAttribute("aria-label",region + " year-over-year monthly demand, with " + selectedYear + " highlighted");
}

let boxArea = null;

function boxTip(px) {
  if (!boxArea) return null;
  const hour = Math.floor((px-boxArea.left)/boxArea.spacing);
  const box = boxArea.hours[hour];
  return box && String(hour).padStart(2,"0") + ":00\n" + ["Max","Upper quartile","Median","Lower quartile","Min"]
    .map((label,at) => label + ": " + formatValue(box[4-at])).join("\n");
}

function drawBoxes(region, month) {
  const space = canvasSpace("boxes");
  const {chart,canvas,width} = space;
  const hours = hourly[region]?.[month];
  boxArea = null;
  if (!hours?.some(Boolean)) {
    chart.fillStyle = "#5b4e66";
    chart.fillText("No hourly observations for this selection.",16,28);
    return;
  }
  const max = Object.values(hourly[region]).flat().reduce((top,box) => box ? Math.max(top,box[4]) : top,0);
  const {left,right,bottom,y} = demandAxes(space,niceMax(max));
  const spacing = (right-left)/24;
  boxArea = {left,spacing,hours};
  const half = spacing*.3;
  hours.forEach((box,hour) => {
    const x = left + spacing*(hour+.5);
    if (hour % (width > 590 ? 2 : 4) === 0) chart.fillText(String(hour).padStart(2,"0"),x,bottom+20);
    if (!box) return;
    const [low,q1,median,q3,high] = box.map(y);
    chart.strokeStyle = "#7738a6";
    chart.fillStyle = "#e5c8f6";
    chart.beginPath();
    chart.moveTo(x,low); chart.lineTo(x,high);
    chart.moveTo(x-half,low); chart.lineTo(x+half,low);
    chart.moveTo(x-half,high); chart.lineTo(x+half,high);
    chart.stroke();
    chart.fillRect(x-half,q3,half*2,Math.max(1,q1-q3));
    chart.strokeRect(x-half,q3,half*2,Math.max(1,q1-q3));
    chart.beginPath();
    chart.moveTo(x-half,median); chart.lineTo(x+half,median);
    chart.stroke();
    chart.fillStyle = "#5b4e66";
  });
  canvas.setAttribute("aria-label",region + " hourly demand quartiles for " + formatMonth(month));
}
