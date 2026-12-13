'use strict';

function metricPoints() {
  if (chartMetric === 'weight') {
    return allDays()
      .filter((day) => day.weight !== null && day.weight !== undefined)
      .map((day) => ({ date: day.date, value: Number(day.weight) }));
  }
  const field = chartMetric === 'waist' ? 'waist' : 'bodyFat';
  return state.measurements
    .filter((entry) => entry[field] !== null && entry[field] !== undefined)
    .map((entry) => ({ date: entry.date, value: Number(entry[field]) }))
    .sort((left, right) => left.date.localeCompare(right.date));
}

function setupCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(rect.width * ratio));
  canvas.height = Math.max(1, Math.round(rect.height * ratio));
  const context = canvas.getContext('2d');
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { context, width: rect.width, height: rect.height };
}

function drawProgressCharts() {
  const metricCanvas = document.getElementById('metricChart');
  if (metricCanvas) drawMetricChart(metricCanvas);
  const xpCanvas = document.getElementById('xpChart');
  if (xpCanvas) drawWeeklyXpChart(xpCanvas);
}

function drawMetricChart(canvas) {
  const setup = setupCanvas(canvas);
  if (!setup) return;
  const { context, width, height } = setup;
  context.clearRect(0, 0, width, height);

  const points = metricPoints();
  if (!points.length) return;

  const margin = { left: 38, right: 10, top: 14, bottom: 26 };
  const plotWidth = Math.max(1, width - margin.left - margin.right);
  const plotHeight = Math.max(1, height - margin.top - margin.bottom);
  const values = points.map((point) => point.value);
  if (chartMetric === 'weight') values.push(Number(state.profile.goalWeight));
  let minimum = Math.min(...values);
  let maximum = Math.max(...values);
  const padding = Math.max(0.6, (maximum - minimum) * 0.18);
  minimum -= padding;
  maximum += padding;
  if (maximum === minimum) maximum = minimum + 1;

  const timeMin = parseDateKey(points[0].date).getTime();
  const timeMax = parseDateKey(points[points.length - 1].date).getTime();
  const timeSpan = Math.max(1, timeMax - timeMin);

  function xFor(date) {
    return margin.left + ((parseDateKey(date).getTime() - timeMin) / timeSpan) * plotWidth;
  }

  function yFor(value) {
    return margin.top + (1 - (value - minimum) / (maximum - minimum)) * plotHeight;
  }

  context.font = '9px Inter, ui-sans-serif, system-ui, sans-serif';
  context.textBaseline = 'middle';

  for (let index = 0; index <= 3; index += 1) {
    const ratio = index / 3;
    const y = margin.top + ratio * plotHeight;
    const value = maximum - ratio * (maximum - minimum);
    context.beginPath();
    context.strokeStyle = 'rgba(255,255,255,0.065)';
    context.lineWidth = 1;
    context.moveTo(margin.left, y);
    context.lineTo(width - margin.right, y);
    context.stroke();
    context.fillStyle = '#63756c';
    context.textAlign = 'right';
    context.fillText(fmt(value, 1), margin.left - 7, y);
  }

  if (chartMetric === 'weight') {
    const goalY = yFor(Number(state.profile.goalWeight));
    if (goalY >= margin.top && goalY <= margin.top + plotHeight) {
      context.save();
      context.beginPath();
      context.setLineDash([4, 5]);
      context.strokeStyle = 'rgba(143,164,154,0.46)';
      context.lineWidth = 1;
      context.moveTo(margin.left, goalY);
      context.lineTo(width - margin.right, goalY);
      context.stroke();
      context.restore();
    }
  }

  const linePoints = points.map((point) => ({
    x: points.length === 1 ? margin.left + plotWidth / 2 : xFor(point.date),
    y: yFor(point.value)
  }));

  const gradient = context.createLinearGradient(0, margin.top, 0, margin.top + plotHeight);
  gradient.addColorStop(0, 'rgba(201,255,77,0.22)');
  gradient.addColorStop(1, 'rgba(201,255,77,0)');

  context.beginPath();
  linePoints.forEach((point, index) => {
    if (index === 0) context.moveTo(point.x, point.y);
    else context.lineTo(point.x, point.y);
  });
  if (linePoints.length > 1) {
    context.lineTo(linePoints[linePoints.length - 1].x, margin.top + plotHeight);
    context.lineTo(linePoints[0].x, margin.top + plotHeight);
    context.closePath();
    context.fillStyle = gradient;
    context.fill();
  }

  context.beginPath();
  linePoints.forEach((point, index) => {
    if (index === 0) context.moveTo(point.x, point.y);
    else context.lineTo(point.x, point.y);
  });
  context.strokeStyle = '#c9ff4d';
  context.lineWidth = 2.4;
  context.lineJoin = 'round';
  context.lineCap = 'round';
  context.stroke();

  context.fillStyle = '#c9ff4d';
  linePoints.forEach((point) => {
    context.beginPath();
    context.arc(point.x, point.y, 2.5, 0, Math.PI * 2);
    context.fill();
  });

  context.fillStyle = '#63756c';
  context.textAlign = 'left';
  context.fillText(formatDate(points[0].date, { month: 'short', day: 'numeric' }), margin.left, height - 10);
  context.textAlign = 'right';
  context.fillText(formatDate(points[points.length - 1].date, { month: 'short', day: 'numeric' }), width - margin.right, height - 10);
}

function weeklyXpSeries() {
  const today = todayKey();
  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(today, index - 6);
    const xp = state.xpEvents
      .filter((event) => event.date === date)
      .reduce((sum, event) => sum + (Number(event.amount) || 0), 0);
    return { date, xp };
  });
}

function drawWeeklyXpChart(canvas) {
  const setup = setupCanvas(canvas);
  if (!setup) return;
  const { context, width, height } = setup;
  context.clearRect(0, 0, width, height);

  const series = weeklyXpSeries();
  const maximum = Math.max(100, ...series.map((item) => item.xp));
  const margin = { left: 8, right: 8, top: 14, bottom: 24 };
  const plotWidth = Math.max(1, width - margin.left - margin.right);
  const plotHeight = Math.max(1, height - margin.top - margin.bottom);
  const slot = plotWidth / series.length;
  const barWidth = Math.max(14, slot * 0.52);

  context.beginPath();
  context.strokeStyle = 'rgba(255,255,255,0.07)';
  context.lineWidth = 1;
  context.moveTo(margin.left, margin.top + plotHeight);
  context.lineTo(width - margin.right, margin.top + plotHeight);
  context.stroke();

  series.forEach((item, index) => {
    const barHeight = (item.xp / maximum) * plotHeight;
    const x = margin.left + slot * index + (slot - barWidth) / 2;
    const y = margin.top + plotHeight - barHeight;
    const gradient = context.createLinearGradient(0, y, 0, margin.top + plotHeight);
    gradient.addColorStop(0, '#c9ff4d');
    gradient.addColorStop(1, 'rgba(70,224,177,0.45)');
    context.fillStyle = item.xp ? gradient : 'rgba(255,255,255,0.055)';
    context.beginPath();
    const radius = Math.min(5, barHeight / 2);
    if (typeof context.roundRect === 'function') {
      context.roundRect(x, y, barWidth, Math.max(2, barHeight), [radius, radius, 0, 0]);
    } else {
      context.rect(x, y, barWidth, Math.max(2, barHeight));
    }
    context.fill();

    context.fillStyle = '#63756c';
    context.font = '8px Inter, ui-sans-serif, system-ui, sans-serif';
    context.textAlign = 'center';
    context.fillText(
      parseDateKey(item.date).toLocaleDateString(undefined, { weekday: 'narrow' }),
      x + barWidth / 2,
      height - 9
    );
  });
}
