function fixed(value, digits = 1) {
  return value.toLocaleString("en", {maximumFractionDigits:digits});
}

function parseHourly(files, monthly) {
  const months = new Set(monthly.map(row => row.month));
  const [header,...records] = files[0].content.trim().split(/\r?\n/);
  const fields = splitCsv(header);
  const tempIndex = fields.indexOf("t1");
  const dateIndex = fields.indexOf("timestamp");
  const countIndex = fields.indexOf("cnt");
  const weekendIndex = fields.indexOf("is_weekend");
  const buckets = {};
  const dayCounts = {};
  const points = {};
  for (const record of records) {
    const cells = splitCsv(record);
    const timestamp = cells[dateIndex];
    const date = timestamp?.slice(0,10);
    const month = date?.slice(0,7);
    const hour = Number(timestamp?.slice(11,13));
    const count = Number(cells[countIndex]);
    const weekend = Number(cells[weekendIndex]);
    if (!months.has(month) || !cells[countIndex] || !cells[weekendIndex] ||
        !Number.isFinite(count) || ![0,1].includes(weekend) || !Number.isInteger(hour) || hour < 0 || hour > 23) continue;
    const day = weekend ? "Weekend" : "Weekday";
    const heat = (buckets[month] ??= {});
    const hours = (heat[day] ??= Array.from({length:24}, () => [0,0]));
    hours[hour][0] += count;
    hours[hour][1]++;
    const days = (dayCounts[month] ??= {});
    (days[day] ??= new Set()).add(date);
    const temperature = Number(cells[tempIndex]);
    if (cells[tempIndex] && Number.isFinite(temperature)) {
      const values = (points[month] ??= {});
      (values[day] ??= []).push([temperature,count]);
    }
  }
  for (const days of Object.values(dayCounts)) {
    for (const day of Object.keys(days)) days[day] = days[day].size;
  }
  return {buckets,dayCounts,points};
}

function drawBikeExtras(row, active) {
  const month = row.month;
  const details = hourly.buckets[month] ?? {};
  const max = Math.max(1,...Object.values(details).flatMap(hours => hours.map(([sum,n]) => n ? sum/n : 0)));
  const heat = byId("bike-heat");
  const header = document.createElement("tr");
  header.append(document.createElement("th"));
  for (let hour=0; hour<24; hour++) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = String(hour).padStart(2,"0");
    header.append(cell);
  }
  const body = active.map(day => {
    const line = document.createElement("tr");
    const label = document.createElement("th");
    label.scope = "row";
    label.textContent = day;
    line.append(label);
    for (const [hour, [sum,n]] of (details[day] ?? Array.from({length:24}, () => [0,0])).entries()) {
      const cell = document.createElement("td");
      const value = n ? sum/n : 0;
      cell.textContent = n ? fixed(value,0) : "–";
      cell.title = day + " at " + String(hour).padStart(2,"0") + ":00 · " + (n ? fixed(value) + " rentals per observed hour" : "No observations");
      if (n) {
        cell.style.background = "color-mix(in srgb, #00695d " + (12 + 85*value/max) + "%, white)";
        if (value/max > .52) cell.style.color = "white";
      }
      line.append(cell);
    }
    return line;
  });
  heat.replaceChildren(header,...body);
  const monthPoints = hourly.points[month] ?? {};
  const points = active.flatMap(day => (monthPoints[day] ?? []).map(point => [...point,day]));
  const plot = byId("bike-scatter");
  const chart = plot.getContext("2d");
  const width = plot.clientWidth;
  const height = plot.clientHeight;
  const ratio = window.devicePixelRatio || 1;
  plot.width = width * ratio;
  plot.height = height * ratio;
  chart.scale(ratio,ratio);
  chart.font = "12px system-ui";
  chart.fillStyle = "#496461";
  if (!points.length) {
    chart.fillText("No temperature observations for this selection.",16,28);
    return;
  }
  const all = Object.values(monthPoints).flat();
  const minTemp = Math.floor(Math.min(...all.map(([t]) => t))/5)*5;
  const maxTemp = Math.max(minTemp+5,Math.ceil(Math.max(...all.map(([t]) => t))/5)*5);
  const maxCount = Math.max(1,Math.ceil(Math.max(...all.map(([,n]) => n))/100)*100);
  const left = 56, right = width-18, top = 28, bottom = height-42;
  const x = temp => left + (temp-minTemp)/(maxTemp-minTemp)*(right-left);
  const y = count => bottom - count/maxCount*(bottom-top);
  chart.strokeStyle = "#d7e4df";
  chart.fillText("Hourly rentals",left,15);
  for (let tick=0; tick<=4; tick++) {
    const value = maxCount*tick/4;
    chart.beginPath();
    chart.moveTo(left,y(value));
    chart.lineTo(right,y(value));
    chart.stroke();
    chart.textAlign = "right";
    chart.fillText(fixed(value,0),left-7,y(value)+4);
    const temp = minTemp + (maxTemp-minTemp)*tick/4;
    chart.textAlign = "center";
    chart.fillText(fixed(temp) + "°",x(temp),bottom+16);
  }
  chart.fillText("Air temperature (°C)",(left+right)/2,height-5);
  chart.globalAlpha = .55;
  for (const [temp,count,day] of points) {
    chart.fillStyle = color(day);
    chart.beginPath();
    chart.arc(x(temp),y(count),3,0,2*Math.PI);
    chart.fill();
  }
  plot.setAttribute("aria-label", points.length + " hourly readings of temperature and rentals in " + formatMonth(month));
}
