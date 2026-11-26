const monthNames = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function quantile(sorted, fraction) {
  const offset = (sorted.length-1)*fraction;
  const lower = Math.floor(offset);
  return sorted[lower] + (sorted[Math.ceil(offset)]-sorted[lower])*(offset-lower);
}

function parseHourly(files, monthly) {
  const included = new Set(monthly.map(row => row.month));
  const result = {};
  for (const {content} of files) {
    const [header,...records] = content.trim().split(/\r?\n/);
    const fields = splitCsv(header);
    const dateIndex = fields.indexOf("Datetime");
    const valueIndex = fields.findIndex(field => /_MW$/i.test(field));
    const region = fields[valueIndex].replace(/_MW$/i,"");
    const months = {};
    for (const record of records) {
      const cells = splitCsv(record);
      const timestamp = cells[dateIndex];
      const month = timestamp?.slice(0,7);
      const hour = Number(timestamp?.slice(11,13));
      const value = Number(cells[valueIndex]);
      if (!included.has(month) || !cells[valueIndex] || !Number.isFinite(value) ||
          !Number.isInteger(hour) || hour < 0 || hour > 23) continue;
      const hours = (months[month] ??= Array.from({length:24}, () => []));
      hours[hour].push(value);
    }
    result[region] = Object.fromEntries(Object.entries(months).map(([month,hours]) => [month,hours.map(values => {
      if (!values.length) return null;
      values.sort((a,b) => a-b);
      return [0,.25,.5,.75,1].map(fraction => quantile(values,fraction));
    })]));
  }
  return result;
}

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
  const {left,right,bottom,y} = demandAxes(space,Math.ceil(max/1000)*1000);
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

function drawBoxes(region, month) {
  const space = canvasSpace("boxes");
  const {chart,canvas,width} = space;
  const hours = hourly[region]?.[month];
  if (!hours?.some(Boolean)) {
    chart.fillStyle = "#5b4e66";
    chart.fillText("No hourly observations for this selection.",16,28);
    return;
  }
  const max = Math.max(...hours.filter(Boolean).map(box => box[4]));
  const {left,right,bottom,y} = demandAxes(space,Math.max(1,Math.ceil(max/1000)*1000));
  const spacing = (right-left)/24;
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
