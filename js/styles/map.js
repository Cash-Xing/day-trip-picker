// 登山地圖：一個圓點是一個景點，不符合篩選條件的會變淡；抽到景點時，在那裡插一支旗子
// 上次選的就是登山地圖時，地圖已經搬到畫面上，不在 <template> 裡了
const mapEl = document.querySelector('.map') ?? document.querySelector('#hero-map').content.querySelector('.map')

// 底圖的範圍是東經 119.75～122.45、北緯 23.3～25.55，用等比例換算景點在圖上的位置（0 是左邊、上面，1 是右邊、下面）
function getMapX(lon) {
	return (lon - 119.75) / (122.45 - 119.75)
}

function getMapY(lat) {
	return (25.55 - lat) / (25.55 - 23.3)
}

// 三千多個圓點畫在同一張 <canvas> 上，比做成三千多個元素快
function drawDots() {
	const canvas = mapEl.querySelector('.map-dots')
	// canvas 的寬高要乘上螢幕的像素密度，在手機上才不會糊
	canvas.width = mapEl.clientWidth * devicePixelRatio
	canvas.height = mapEl.clientHeight * devicePixelRatio
	const radius = Math.max(mapEl.clientWidth / 460, 1) * devicePixelRatio
	const styles = getComputedStyle(document.documentElement) // 圓點和卡片用同一套顏色：樣式表裡的 --nature、--food…
	const matched = new Set(getFilteredSpots())
	const ordered = [...spots].sort((a, b) => matched.has(a) - matched.has(b)) // 淡的先畫，符合條件的才不會被蓋住

	const pen = canvas.getContext('2d')
	for (const spot of ordered) {
		pen.globalAlpha = matched.has(spot) ? 0.9 : 0.12
		pen.fillStyle = styles.getPropertyValue(`--${spot.type}`)
		pen.beginPath()
		pen.arc(getMapX(spot.lon) * canvas.width, getMapY(spot.lat) * canvas.height, radius, 0, Math.PI * 2)
		pen.fill()
	}
}

styleEffects.map = {
	listed: drawDots,
	drawn(spot) {
		const flagEl = mapEl.querySelector('.map-flag')
		flagEl.textContent = spot.name
		flagEl.style.setProperty('--x', `${getMapX(spot.lon) * 100}%`)
		flagEl.style.setProperty('--y', `${getMapY(spot.lat) * 100}%`)
	},
}

// 地圖出現在畫面上，或大小改變時重畫。等全部的程式都載入再開始，因為 spots 寫在 main.js
document.addEventListener('DOMContentLoaded', () => {
	new ResizeObserver(drawDots).observe(mapEl)
})
