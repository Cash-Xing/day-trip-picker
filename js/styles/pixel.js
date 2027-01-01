// 像素冒險：景點的照片捲進畫面時，先是大格子的馬賽克，再一步一步變清楚，像以前的遊戲換場景
const MOSAIC_STEPS = [10, 18, 32, 60] // 橫的分成幾格，越多越清楚
const MOSAIC_DELAY = 130 // 每一步停多久（毫秒）

// 把照片縮得很小，畫在疊在上面的 <canvas>；樣式表再把它放大到和照片一樣大，就會看到一格一格的
async function playMosaic(img) {
	const canvas = createEl('canvas')
	img.after(canvas)
	for (const cells of MOSAIC_STEPS) {
		canvas.width = cells
		canvas.height = cells * (img.naturalHeight / img.naturalWidth) // 比例和照片相同
		canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
		await new Promise((resolve) => {
			setTimeout(resolve, MOSAIC_DELAY)
		})
	}
	canvas.remove() // 播完就拿掉，露出下面的照片
}

// 照片一露出來就開始播，一張只播一次
const photoObserver = new IntersectionObserver((entries) => {
	for (const { isIntersecting, target } of entries) {
		if (!isIntersecting || currentStyle !== 'pixel') continue
		photoObserver.unobserve(target)
		playMosaic(target)
	}
})

// 照片下載好才開始注意它有沒有捲進畫面。load 不會往外層傳，第三個參數寫 true 才收得到
if (!isMotionReduced()) spotListEl.addEventListener('load', (e) => photoObserver.observe(e.target), true)

// 精選景點的登山客：往下一站移動時才走路，到了就停下來
const hikerEl = document.querySelector('.featured-train')
hikerEl.addEventListener('transitionstart', () => hikerEl.classList.add('is-walking'))
hikerEl.addEventListener('transitionend', () => hikerEl.classList.remove('is-walking'))
