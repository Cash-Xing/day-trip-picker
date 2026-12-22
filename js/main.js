// 入口：負責開頁流程與按鈕事件（最後載入）
const PAGE_SIZE = 12
const keywordInput = document.querySelector('#keywordInput')
const regionSelect = document.querySelector('#regionSelect')
const typeSelect = document.querySelector('#typeSelect')
let spots = []
let visibleCount = PAGE_SIZE
let dayTrip = [] // 目前排好的一日遊，dayTrip[0] 是第一站
let nearbyRestaurants = [] // 中午那一站附近的全部餐廳
let restaurantStart = 0 // 目前這一批從第幾家開始，0 是第一家

function getTravelMode() {
	return document.querySelector('[name="travelMode"]:checked').value
}

// 統一寫法：英文轉小寫、「臺」換成「台」，比對時就不受寫法影響
function normalizeText(text) {
	return text.trim().toLowerCase().replaceAll('臺', '台')
}

// 篩選：三個條件都符合才留下，沒填的條件視為不限
function getFilteredSpots() {
	const region = regionSelect.value
	const type = typeSelect.value
	// 用空格分開的關鍵字要全部符合，例如「台中 公園」
	const words = normalizeText(keywordInput.value).split(/\s+/)

	return spots.filter((spot) => {
		if (region && spot.region !== region) return false
		if (type && spot.type !== type) return false
		const text = normalizeText(`${spot.name} ${spot.city}${spot.town}`)
		return words.every((word) => text.includes(word))
	})
}

function updateSpots() {
	renderSpots(getFilteredSpots(), visibleCount, getTravelMode())
}

// 條件改變時，從前 12 個重新顯示；資料還沒讀到時先不動作
function applyFilters() {
	visibleCount = PAGE_SIZE
	if (spots.length > 0) updateSpots()
}

// 開頁：先顯示載入中，成功就產生卡片，失敗就顯示錯誤提示
async function init() {
	showLoading()
	try {
		spots = await getSpots()
		updateSpots()
	} catch (err) {
		console.error(err)
		showError()
	}
}

// 關鍵字：注音還在選字時先不搜尋，選完字（compositionend）才搜尋
keywordInput.addEventListener('input', (e) => {
	if (!e.isComposing) applyFilters()
})
keywordInput.addEventListener('compositionend', applyFilters)

regionSelect.addEventListener('change', applyFilters)
typeSelect.addEventListener('change', applyFilters)

// 清除條件：關鍵字、地區、類型一起還原
document.querySelector('#clearFiltersBtn').addEventListener('click', () => {
	keywordInput.value = ''
	regionSelect.value = ''
	typeSelect.value = ''
	applyFilters()
})

// 載入更多：每次多顯示 12 個，並把焦點移到第一張新卡片，方便鍵盤操作
loadMoreBtn.addEventListener('click', () => {
	const firstNewIndex = visibleCount
	visibleCount += PAGE_SIZE
	updateSpots()
	spotListEl.children[firstNewIndex]?.querySelector('button, a').focus({ preventScroll: true })
})

// 切換交通方式：重新產生卡片和一日遊，換成對應的路線
document.querySelectorAll('[name="travelMode"]').forEach((input) => {
	input.addEventListener('change', () => {
		if (spots.length > 0) updateSpots()
		if (dayTrip.length > 0) updateDayTrip(sortStops(dayTrip))
	})
})

// 面板裡的切換按鈕：等於幫使用者點另一個交通方式，會觸發上面的 change
switchModeBtn.addEventListener('click', () => {
	document.querySelector('[name="travelMode"]:not(:checked)').click()
})

// 重新產生面板；driving 是車程的結果或狀態，例如 { legs, totalMinutes }、{ isLoading: true }
function showDayTrip(driving) {
	const canAdd = dayTrip.length < MAX_STOPS && getCandidates(dayTrip, spots).length > 0
	renderDayTrip(dayTrip, { canAdd, mode: getTravelMode(), ...driving })
}

// 更新一日遊：先顯示直線距離，開車時再去讀車程
function updateDayTrip(stops) {
	dayTrip = stops
	const needDriving = getTravelMode() === 'driving' && stops.length > 1
	showDayTrip({ isLoading: needDriving })
	updateRestaurants()
	if (needDriving) loadDriving(stops)
}

// 更新附近餐廳：讀取時如果中午那一站換了，舊的結果就不用
async function updateRestaurants() {
	const center = getLunchStop(dayTrip)
	renderRestaurants(center, { isLoading: true })
	try {
		const list = getNearbyRestaurants(center, await getRestaurants())
		if (center !== getLunchStop(dayTrip)) return
		nearbyRestaurants = list
		restaurantStart = 0
		renderRestaurants(center, { list })
	} catch (err) {
		console.error(err)
		if (center === getLunchStop(dayTrip)) renderRestaurants(center, { isFailed: true })
	}
}

// 換一批：往後看 3 家，看完最後一批再回到第一批
nextRestaurantsBtn.addEventListener('click', () => {
	restaurantStart += RESTAURANT_PAGE_SIZE
	if (restaurantStart >= nearbyRestaurants.length) restaurantStart = 0
	renderRestaurants(getLunchStop(dayTrip), { list: nearbyRestaurants, start: restaurantStart })
})

// 讀取車程，並改成較省時的順序
async function loadDriving(stops) {
	// 等 0.4 秒再查：連續按「換一個」時只查最後一次，不會一直呼叫免費伺服器
	await new Promise((resolve) => setTimeout(resolve, 400))
	if (dayTrip !== stops) return

	let driving
	try {
		const plan = planDriving(stops, await getDrivingTable(stops))
		if (dayTrip !== stops) return // 等待時行程又換了，舊的結果就不用
		dayTrip = plan.stops
		driving = plan
	} catch (err) {
		console.error(err)
		if (dayTrip !== stops) return
		driving = { isFailed: true }
	}

	// 重新產生後按鈕會是新的，所以先記住焦點在哪一站的哪個按鈕，再放回去
	const { action, index } = dayTripListEl.contains(document.activeElement) ? document.activeElement.dataset : {}
	showDayTrip(driving)
	if (getLunchStop(dayTrip) !== getLunchStop(stops)) updateRestaurants() // 順序變了，中午那一站也換了
	if (!action) return
	const item = dayTripListEl.children[dayTrip.indexOf(stops[index])]
	item.querySelector(`[data-action="${action}"]`).focus()
}

// 換一個、加一站：更新後把焦點移到新的那一站，方便鍵盤操作
function showNewStop(stops) {
	const newIndex = stops.findIndex((stop) => !dayTrip.includes(stop))
	if (newIndex === -1) {
		showDayTripMessages(['附近沒有其他合適的景點可以換了。'])
		return
	}
	updateDayTrip(stops)
	dayTripListEl.children[newIndex].querySelector('button').focus()
}

// 排一日遊：卡片是動態產生的，所以監聽外層（事件委派）
spotListEl.addEventListener('click', (e) => {
	const btn = e.target.closest('[data-action="plan"]')
	if (!btn) return
	const first = spots.find((spot) => spot.id === btn.dataset.id)
	updateDayTrip(planDayTrip(first, spots))
	document.querySelector('#dayTripBody').scrollTop = 0
})

// 面板裡的「換一個」和「刪除」
dayTripListEl.addEventListener('click', (e) => {
	const btn = e.target.closest('[data-action]')
	if (!btn) return
	const index = Number(btn.dataset.index)
	if (btn.dataset.action === 'swap') {
		showNewStop(swapStop(dayTrip, index, spots))
	} else {
		updateDayTrip(dayTrip.filter((stop, i) => i !== index))
		addStopBtn.focus()
	}
})

addStopBtn.addEventListener('click', () => showNewStop(addStop(dayTrip, spots)))

// 關閉面板後，把焦點放回原本那張卡片（切換交通方式時卡片會重新產生，Bootstrap 找不到舊按鈕）
document.querySelector('#dayTripPanel').addEventListener('hidden.bs.offcanvas', () => {
	spotListEl.querySelector(`[data-action="plan"][data-id="${dayTrip[0].id}"]`)?.focus({ preventScroll: true })
})

// 重新載入按鈕是動態產生的，所以監聽外層（事件委派）
spotStatusEl.addEventListener('click', (e) => {
	if (e.target.closest('[data-action="retry"]')) init()
})

init()
