// 畫面（四）：附近吃什麼，放在一日遊面板的下方
const restaurantStatusEl = document.querySelector('#restaurantStatus')
const restaurantListEl = document.querySelector('#restaurantList')
const nextRestaurantsBtn = document.querySelector('#nextRestaurantsBtn')
const moreRestaurantsEl = document.querySelector('#moreRestaurants')
const restaurantNoteEl = document.querySelector('#restaurantNote')

// 餐廳的熱門標籤：各用不同的圖示和顏色（顏色寫在 style.css）
const RESTAURANT_TAGS = {
	得獎推薦: { icon: 'bi-trophy-fill', className: 'tag-award' },
	老字號: { icon: 'bi-clock-history', className: 'tag-classic' },
	排隊人氣: { icon: 'bi-fire', className: 'tag-popular' },
}

// 熱門標籤：圖示加文字，不只靠顏色分辨
function createTagEl(tag) {
	const { icon, className } = RESTAURANT_TAGS[tag]
	const tagEl = createEl('span', `badge fw-normal ${className}`)
	tagEl.append(createIcon(icon), ` ${tag}`)
	return tagEl
}

// 地址和營業時間：用 HTML 內建的 details，按「詳細」才展開，不用另外寫 JavaScript
function createDetailEl(restaurant) {
	const detail = createEl('details', 'small')
	const summary = createEl('summary', '', '詳細')
	summary.setAttribute('aria-label', `詳細：${restaurant.name}的地址與營業時間`)
	detail.append(
		summary,
		createEl('p', 'mb-1', `地址：${restaurant.address}`),
		createEl('p', 'mb-1', `營業時間：${restaurant.hours || '官方未提供'}`),
	)
	return detail
}

// 其中一家餐廳：左邊照片，右邊店名、標籤、類型、距離和一句介紹
function createRestaurantItem(restaurant) {
	const item = createEl('li', 'restaurant d-flex gap-3')
	const body = createEl('div', 'restaurant-body')
	body.append(createEl('h4', 'h6 fw-bold mb-1', restaurant.name))

	if (restaurant.tags.length > 0) {
		const tags = createEl('div', 'd-flex flex-wrap gap-1 mb-1')
		tags.append(...restaurant.tags.map(createTagEl))
		body.append(tags)
	}
	const distance = `約 ${restaurant.km.toFixed(1)} 公里`
	body.append(createEl('p', 'small mb-1', restaurant.type ? `${restaurant.type}・${distance}` : distance))
	if (restaurant.intro) body.append(createEl('p', 'small text-body-secondary mb-1', restaurant.intro))

	const url = getMapSearchUrl(`${restaurant.name} ${restaurant.address}`)
	const actions = createEl('div', 'd-flex flex-wrap column-gap-3')
	actions.append(createDetailEl(restaurant), createMapLink('small', '看評分與位置', 'bi-geo-alt', url, `${restaurant.name}的評分與位置`))
	body.append(actions)
	item.append(createPhotoEl(restaurant, 'bi-fork-knife'), body)
	return item
}

// 附近餐廳區塊；center 是當作中心的那一站
// list 是附近的全部餐廳，從第 start 家開始顯示一批；isLoading：讀取中；isFailed：讀取失敗
// 沒有餐廳時，仍可用下方連結在 Google 地圖找
function renderRestaurants(center, { list = [], start = 0, isLoading, isFailed }) {
	const visible = list.slice(start, start + RESTAURANT_PAGE_SIZE)
	const canChange = list.length > RESTAURANT_PAGE_SIZE
	let text = `「${center.name}」${RESTAURANT_KM} 公里內有 ${list.length} 家`
	if (canChange) text += `，目前是第 ${start + 1}${visible.length > 1 ? `–${start + visible.length}` : ''} 家`
	text += list.length > 1 ? '。熱門的排前面，距離是直線距離。' : '。距離是直線距離。'
	if (isLoading) text = '餐廳讀取中…'
	else if (isFailed) text = '餐廳資料暫時讀不到，可以先在 Google 地圖找。'
	else if (list.length === 0) text = `官方資料裡，「${center.name}」${RESTAURANT_KM} 公里內沒有餐廳，可以在 Google 地圖找。`

	restaurantStatusEl.textContent = text
	restaurantListEl.replaceChildren(...visible.map(createRestaurantItem))
	nextRestaurantsBtn.classList.toggle('d-none', !canChange)
	restaurantNoteEl.classList.toggle('d-none', list.length === 0) // 沒有餐廳時，不用說明標籤
	moreRestaurantsEl.href = getMapSearchUrl(`${center.city}${center.town} ${center.name} 附近餐廳`)
}
