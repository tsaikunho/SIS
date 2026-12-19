<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Chart, ArcElement, BarElement, CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler } from 'chart.js'
Chart.register(ArcElement, BarElement, CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler)
const props = defineProps({ type: { type: String, required: true }, labels: { type: Array, default: () => [] }, values: { type: Array, default: () => [] }, series: { type: Array, default: () => [] } })
const canvas = ref(null)
let chart
const config = computed(() => {
  const common = { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: props.type === 'doughnut' ? 'bottom' : 'top', labels: { usePointStyle: true, boxWidth: 8 } }, tooltip: { callbacks: { label: context => `${context.dataset.label || context.label}: NT$ ${Number(context.raw || 0).toLocaleString('zh-TW',{maximumFractionDigits:0})}` } } } }
  if (props.type === 'doughnut') return { type: 'doughnut', data: { labels: props.labels, datasets: [{ data: props.values, borderWidth: 2, hoverOffset: 6 }] }, options: { ...common, cutout: '62%' } }
  if (props.type === 'line') return { type: 'line', data: { labels: props.labels, datasets: [{ label: '資產總額', data: props.values, tension: .3, fill: true, pointRadius: 3 }] }, options: { ...common, scales: { y: { ticks: { callback: value => `NT$ ${(value/10000).toFixed(0)}萬` } } } } }
  return { type: 'bar', data: { labels: props.labels, datasets: props.series.length ? props.series : [{ label: '投資損益', data: props.values }] }, options: { ...common, indexAxis: 'y', scales: { x: { ticks: { callback: value => `NT$ ${(value/10000).toFixed(0)}萬` } } } } }
})
function render() { if (!canvas.value) return; if (chart) chart.destroy(); chart = new Chart(canvas.value, config.value) }
onMounted(render)
watch(config, render, { deep: true })
onBeforeUnmount(() => chart?.destroy())
</script>
<template><div class="chart-wrap"><canvas ref="canvas"></canvas></div></template>
