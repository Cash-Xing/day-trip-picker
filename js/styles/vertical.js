// 直排雜誌：封面照片用精選輪播的第一個景點，換日期或地區時，封面也跟著換
const COVER_TIMEOUT = 4000 // 等 4 秒還沒讀到，就改用下一個景點
// 用過直排雜誌的話，封面已經從 <template> 搬到 heroes 裡（style-switch.js）
const coverEl = (heroes.vertical ?? document.querySelector('#hero-vertical').content).querySelector('.cover-photo')

// 下載封面照片：讀到了回傳 <img>；讀不到，或等太久，回傳 null
function loadCover(spot) {
	return new Promise((resolve) => {
		const img = createEl('img')
		img.alt = `${spot.name}的照片`
		img.addEventListener('load', () => resolve(img))
		img.addEventListener('error', () => resolve(null))
		setTimeout(() => resolve(null), COVER_TIMEOUT) // Promise 只算第一次的結果，已經讀到的話，這裡不會有作用
		img.src = getLargeUrl(spot.image)
	})
}

// 從第一個景點開始試，讀到照片才換上去，封面才不會空白
async function showCover() {
	const list = featuredList
	for (const spot of list) {
		const img = await loadCover(spot)
		if (list !== featuredList) return // 等照片時換了日期或地區，舊的清單就不用了
		if (!img) continue
		coverEl.replaceChildren(img, createEl('figcaption', '', `封面・${spot.name}・${spot.city}${spot.town}`))
		return
	}
}

styleEffects.vertical = { featured: showCover }
