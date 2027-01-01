// 入口：負責開頁流程與按鈕事件（最後載入）
const PAGE_SIZE = 12
const FEATURED_SIZE = 12 // 精選輪播最多放幾個景點
const DRAW_NAMES = 12 // 抽籤動畫會先閃過幾個景點名稱
const LATE_TODAY = toMinutes('14:00') // 下午 2 點以後才打開的，預設排明天；這時才出門，大多只排得下 2～3 站
const LAST_TODAY = toMinutes('20:00') // 晚上 8 點以後，就不能選今天了
const keywordInput = document.querySelector('#keywordInput')
const regionSelect = document.querySelector('#regionSelect')
const typeSelect = document.querySelector('#typeSelect')
const tripDateInput = document.querySelector('#tripDate')
const drawBtn = document.querySelector('#drawBtn')
const dayTripPanelEl = document.querySelector('#dayTripPanel')
const deleteTripModalEl = document.querySelector('#deleteTripModal')
const drawStatusEl = document.querySelector('#drawStatus')
const saveTripStatusEl = document.querySelector('#saveTripStatus')
const tripStatusEl = document.querySelector('#tripStatus')
let spots = []
let featuredSpots = [] // 精選景點，開頁時先打亂順序
let forecast = null // 各鄉鎮市區 7 天的天氣，還沒讀到或讀取失敗時是 null
let isWeatherLoading = false
let visibleCount = PAGE_SIZE
let dayTrip = [] // 目前排好的一日遊，依順序排列
let daySchedule = [] // 每一站幾點到、玩到幾點，和 dayTrip 的順序相同
let isCustomTrip = false // 使用者有沒有自己換過、加過或刪過景點
let chosenSpot = null // 使用者選的或抽到的景點，不能更換；通常是第一站，夜市和夜景則是最後一站
let isDrawing = false // 抽籤動畫播放中
let planSource = drawBtn // 從哪裡打開一日遊面板：抽籤按鈕、景點列表或精選輪播
let nearbyRestaurants = [] // 中午那一站附近的全部餐廳
let restaurantStart = 0 // 目前這一批從第幾家開始，0 是第一家

function getTravelMode() {
	return document.querySelector('[name="travelMode"]:checked').value
}

// 目前的交通方式，用哪一個方法估計兩站之間要幾分鐘
function getEstimate() {
	return ESTIMATES[getTravelMode()]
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

// 依選擇的日期，更新每個景點的開放時間，和第一站幾點開始；日期被清空時，開放時間先用可以選的第一天
function updateHours() {
	setSpotsHours(spots, tripDateInput.value || tripDateInput.min)
	setDayStart(tripDateInput.value)
}

function updateSpots() {
	renderSpots(sortByWeather(getFilteredSpots()), visibleCount, getTravelMode())
	runEffect('listed')
}

// 打亂順序：給每個景點一個隨機數字，再依數字排序
function shuffle(list) {
	return list
		.map((item) => ({ item, order: Math.random() }))
		.sort((a, b) => a.order - b.order)
		.map(({ item }) => item)
}

// 精選輪播：只看日期和地區，不受下方列表的關鍵字和類型影響；排除的規則和抽籤相同
function updateFeatured() {
	const region = regionSelect.value
	const list = featuredSpots.filter((spot) => !region || spot.region === region)
	renderFeatured(sortByWeather(getDrawPool(list)).slice(0, FEATURED_SIZE))
	runEffect('featured')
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
		featuredSpots = shuffle(spots.filter((spot) => spot.featured && spot.image)) // 輪播是滿版的，只放有照片的
		updateHours()
		updateSpots()
	} catch (err) {
		console.error(err)
		showError()
		return
	}
	updateFeatured()
	loadWeather() // 景點先顯示，天氣讀到再補上，天氣失敗也不影響列表
}

// 日期欄位：只能選有天氣預報的 7 天。預設今天，但是時間不早時，先幫使用者選明天
function initTripDate() {
	const now = getNowMinutes()
	tripDateInput.min = getDateText(now < LAST_TODAY ? 0 : 1)
	tripDateInput.max = getDateText(FORECAST_DAYS - 1)
	tripDateInput.value = getDateText(now < LATE_TODAY ? 0 : 1)
	if (now >= LATE_TODAY) drawStatusEl.textContent = '今天剩下的時間不多，先幫你選明天，也可以自己改日期。'
}

// 把 2026-12-23 變成 12/23
function formatDate(date) {
	const [, month, day] = date.split('-').map(Number)
	return `${month}/${day}`
}

// 依選擇的日期更新每個景點的開放時間和天氣，並重新排序
function updateWeather() {
	const date = tripDateInput.value
	updateHours() // 天氣的推薦等級會看當天有沒有開，所以要先更新
	setSpotsWeather(spots, forecast, date)
	if (!forecast) {
		showWeatherStatus('天氣暫時無法取得，景點先照原本的順序顯示，其他功能仍可使用。換個日期會再試一次。', true)
	} else if (!forecast.dates.includes(date)) {
		showWeatherStatus(`請選 ${formatDate(tripDateInput.min)} 到 ${formatDate(tripDateInput.max)} 之間的日期，才有天氣預報。`, true)
	} else {
		showWeatherStatus(`依 ${formatDate(date)} 的天氣推薦，適合的排在前面，當天公休的排在最後。天氣是各鄉鎮市區的預報，山區可能不同。`)
	}
	updateSpots()
	updateFeatured()
}

// 讀取天氣：成功或失敗都會更新列表
async function loadWeather() {
	if (isWeatherLoading) return // 正在讀取時換日期，讀完就會用新的日期
	isWeatherLoading = true
	showWeatherStatus('天氣讀取中…')
	try {
		forecast = await getForecast(spots)
	} catch (err) {
		console.error(err)
	}
	isWeatherLoading = false
	updateWeather()
	// 天氣比較晚讀到，而且一日遊已經排好時，也補上天氣
	if (forecast && dayTrip.length > 0) updateDayTrip(dayTrip)
}

// 換日期：從前 12 個重新顯示；之前讀取失敗的話，再試一次
tripDateInput.addEventListener('change', () => {
	if (spots.length === 0) return
	visibleCount = PAGE_SIZE
	if (forecast) {
		updateWeather()
		return
	}
	updateHours()
	updateSpots()
	updateFeatured()
	loadWeather()
})

// 在日期欄位按 Enter 時，不要送出表單讓頁面重新載入
document.querySelector('#planForm').addEventListener('submit', (e) => e.preventDefault())

// 關鍵字：注音還在選字時先不搜尋，選完字（compositionend）才搜尋
keywordInput.addEventListener('input', (e) => {
	if (!e.isComposing) applyFilters()
})
keywordInput.addEventListener('compositionend', applyFilters)

regionSelect.addEventListener('change', () => {
	applyFilters()
	updateFeatured()
})
typeSelect.addEventListener('change', applyFilters)

// 清除條件：關鍵字、地區、類型一起還原
document.querySelector('#clearFiltersBtn').addEventListener('click', () => {
	keywordInput.value = ''
	regionSelect.value = ''
	typeSelect.value = ''
	applyFilters()
	updateFeatured()
})

// 載入更多：每次多顯示 12 個，並把焦點移到第一張新卡片，方便鍵盤操作
loadMoreBtn.addEventListener('click', () => {
	const firstNewIndex = visibleCount
	visibleCount += PAGE_SIZE
	updateSpots()
	spotListEl.children[firstNewIndex]?.querySelector('button, a').focus({ preventScroll: true })
})

// 切換交通方式：卡片換成對應的路線；花的時間不同，所以一日遊也重新排
// 使用者自己改過的行程就保留原本的景點，只調整順序，時間不夠的會顯示提醒
document.querySelectorAll('[name="travelMode"]').forEach((input) => {
	input.addEventListener('change', () => {
		if (spots.length > 0) updateSpots()
		if (dayTrip.length === 0) return
		updateDayTrip(isCustomTrip ? sortStops(dayTrip, chosenSpot, getEstimate()) : planDayTrip(chosenSpot, spots, getEstimate()))
	})
})

// 面板裡的切換按鈕：等於幫使用者點另一個交通方式，會觸發上面的 change
switchModeBtn.addEventListener('click', () => {
	document.querySelector('[name="travelMode"]:not(:checked)').click()
})

// 重新產生面板；driving 是車程的結果或狀態，例如 { legs, totalMinutes }、{ isLoading: true }
function showDayTrip(driving) {
	const canAdd = dayTrip.length < MAX_STOPS && Boolean(findNextStop(dayTrip, chosenSpot, spots, getEstimate()))
	renderDayTrip(dayTrip, { chosen: chosenSpot, schedule: daySchedule, canAdd, date: tripDateInput.value, mode: getTravelMode(), ...driving })
}

// 更新一日遊：先用估計的交通時間和直線距離，開車時再去讀車程
function updateDayTrip(stops) {
	dayTrip = stops
	daySchedule = getSchedule(stops, getEstimate())
	showNotice(saveTripStatusEl, '') // 行程換了，清掉上一次的儲存提示
	const needDriving = getTravelMode() === 'driving' && stops.length > 1
	showDayTrip({ isLoading: needDriving })
	updateRestaurants()
	if (needDriving) loadDriving(stops)
}

// 更新附近餐廳：讀取時如果吃午餐的那一站換了，舊的結果就不用
async function updateRestaurants() {
	const center = getLunchStop(dayTrip, daySchedule)
	renderRestaurants(center, { isLoading: true })
	try {
		const list = getNearbyRestaurants(center, await getRestaurants())
		if (center !== getLunchStop(dayTrip, daySchedule)) return
		nearbyRestaurants = list
		restaurantStart = 0
		renderRestaurants(center, { list })
	} catch (err) {
		console.error(err)
		if (center === getLunchStop(dayTrip, daySchedule)) renderRestaurants(center, { isFailed: true })
	}
}

// 換一批：往後看 3 家，看完最後一批再回到第一批
nextRestaurantsBtn.addEventListener('click', () => {
	restaurantStart += RESTAURANT_PAGE_SIZE
	if (restaurantStart >= nearbyRestaurants.length) restaurantStart = 0
	renderRestaurants(getLunchStop(dayTrip, daySchedule), { list: nearbyRestaurants, start: restaurantStart })
})

// 讀取車程，並改成較省時的順序
async function loadDriving(stops) {
	// 等 0.4 秒再查：連續按「換一個」時只查最後一次，不會一直呼叫免費伺服器
	await new Promise((resolve) => setTimeout(resolve, 400))
	if (dayTrip !== stops) return

	const lunchStop = getLunchStop(dayTrip, daySchedule)
	let driving
	try {
		const plan = planDriving(stops, chosenSpot, await getDrivingTable(stops))
		if (dayTrip !== stops) return // 等待時行程又換了，舊的結果就不用
		dayTrip = plan.stops
		daySchedule = plan.schedule
		driving = plan
	} catch (err) {
		console.error(err)
		if (dayTrip !== stops) return
		driving = { isFailed: true }
	}

	// 重新產生後按鈕會是新的，所以先記住焦點在哪一站的哪個按鈕，再放回去
	const { action, index } = dayTripListEl.contains(document.activeElement) ? document.activeElement.dataset : {}
	showDayTrip(driving)
	if (getLunchStop(dayTrip, daySchedule) !== lunchStop) updateRestaurants() // 順序或時間變了，吃午餐的那一站也換了
	if (!action) return
	const item = dayTripListEl.children[dayTrip.indexOf(stops[index])]
	item.querySelector(`[data-action="${action}"]`).focus()
}

// 換一個、加一站：更新後把焦點移到新的那一站，方便鍵盤操作
function showNewStop(stops) {
	const newIndex = stops.findIndex((stop) => !dayTrip.includes(stop))
	if (newIndex === -1) {
		showDayTripMessages(['附近沒有其他時間合適的景點可以換了。'])
		return
	}
	isCustomTrip = true
	updateDayTrip(stops)
	dayTripListEl.children[newIndex].querySelector('button').focus()
}

// 用選的景點排好一天，並把面板捲回最上面
function startDayTrip(chosen) {
	chosenSpot = chosen
	isCustomTrip = false
	setDayStart(tripDateInput.value) // 網頁可能開很久了，所以再看一次現在幾點
	updateDayTrip(planDayTrip(chosen, spots, getEstimate()))
	document.querySelector('#dayTripBody').scrollTop = 0
}

function pickRandom(list) {
	return list[Math.floor(Math.random() * list.length)]
}

// 幫我決定：從目前的篩選結果隨機抽出一個景點，播完動畫後排好一天並打開面板
drawBtn.addEventListener('click', () => {
	if (isDrawing) return // 動畫還沒播完時，連按不會重複抽
	if (spots.length === 0) {
		drawStatusEl.textContent = '景點資料還沒讀到，請稍後再試。'
		return
	}
	setDayStart(tripDateInput.value) // 網頁可能開很久了，先看現在幾點，才不會抽到來不及去的
	const pool = getDrawPool(getFilteredSpots())
	if (pool.length === 0) {
		drawStatusEl.textContent = '目前的條件抽不到景點，請換個日期或地區，或按下方的「清除條件」再試一次。'
		return
	}
	// 還有其他選擇時，不要連續抽到同一個
	const others = pool.filter((spot) => spot !== chosenSpot)
	const choices = others.length > 0 ? others : pool
	const drawn = pickRandom(choices)
	const names = Array.from({ length: DRAW_NAMES }, () => pickRandom(choices).name)

	isDrawing = true
	drawStatusEl.textContent = '抽籤中…'
	playDraw([...names, drawn.name], async () => {
		await runEffect('decided') // 動漫怪獸的特寫播完，才往下打開面板；其他風格不用等
		drawnSpot = drawn
		runEffect('drawn', drawn)
		isDrawing = false
		// 動畫播放時，使用者自己打開了別的一日遊，就不要蓋掉
		if (dayTripPanelEl.matches('.show, .showing')) {
			drawStatusEl.textContent = '你已經選了其他景點，這次抽籤先取消。'
			return
		}
		drawStatusEl.textContent = `從 ${pool.length.toLocaleString()} 個景點中抽到「${drawn.name}」，不喜歡可以再抽一次。`
		planSource = drawBtn
		startDayTrip(drawn)
		bootstrap.Offcanvas.getOrCreateInstance(dayTripPanelEl).show()
	})
})

// 排一日遊：卡片是動態產生的，所以監聽外層（事件委派），景點列表和精選輪播共用
function handlePlanClick(e) {
	const btn = e.target.closest('[data-action="plan"]')
	if (!btn) return
	planSource = e.currentTarget
	startDayTrip(spots.find((spot) => spot.id === btn.dataset.id))
}

spotListEl.addEventListener('click', handlePlanClick)
featuredListEl.addEventListener('click', handlePlanClick)

// 面板裡的「換一個」和「刪除」
dayTripListEl.addEventListener('click', (e) => {
	const btn = e.target.closest('[data-action]')
	if (!btn) return
	const index = Number(btn.dataset.index)
	if (btn.dataset.action === 'swap') {
		showNewStop(swapStop(dayTrip, index, chosenSpot, spots, getEstimate()))
	} else {
		isCustomTrip = true
		updateDayTrip(sortStops(dayTrip.filter((stop, i) => i !== index), chosenSpot, getEstimate()))
		addStopBtn.focus()
	}
})

addStopBtn.addEventListener('click', () => showNewStop(addStop(dayTrip, chosenSpot, spots, getEstimate())))

// 關閉面板後，把焦點放回「幫我決定」或原本那張卡片（切換交通方式時卡片會重新產生，Bootstrap 找不到舊按鈕）
dayTripPanelEl.addEventListener('hidden.bs.offcanvas', () => {
	if (planSource === drawBtn) {
		drawBtn.focus({ preventScroll: true })
		return
	}
	planSource.querySelector(`[data-action="plan"][data-id="${chosenSpot.id}"]`)?.focus({ preventScroll: true })
})

// 加入行程：同一組景點只存一次
document.querySelector('#saveTripBtn').addEventListener('click', () => {
	const trips = getTrips()
	const same = trips.find((trip) => isSameTrip(trip.stops, dayTrip))
	if (same) {
		showNotice(saveTripStatusEl, `這組景點已經在「我的行程」裡了，日期是 ${formatTripDate(same.date)}。`, 'warning')
		return
	}
	const trip = createTrip(dayTrip, tripDateInput.value, getTravelMode())
	if (updateTrips([...trips, trip], saveTripStatusEl)) {
		renderTrips(getTrips())
		showNotice(saveTripStatusEl, '已加入「我的行程」，關閉面板後可在頁面下方查看。')
	}
})

// 存檔：成功回傳 true；失敗時在 statusEl 顯示提示並回傳 false
function updateTrips(trips, statusEl = tripStatusEl) {
	try {
		saveTrips(trips)
		showNotice(tripStatusEl, '')
		return true
	} catch (err) {
		console.error(err)
		showNotice(statusEl, '這次的變更存不進瀏覽器，可能是空間已滿或停用了儲存功能。', 'danger')
		return false
	}
}

// 修改其中一筆行程，例如 changeTrip(id, { visited: true })
function changeTrip(id, changes) {
	return updateTrips(getTrips().map((trip) => (trip.id === id ? { ...trip, ...changes } : trip)))
}

// 行程卡片是動態產生的，所以監聽外層（事件委派）
// 備註：邊打邊存，不重新產生卡片，游標才不會跑掉
tripListEl.addEventListener('input', (e) => {
	if (e.target.dataset.action !== 'note') return
	changeTrip(e.target.closest('.trip-card').dataset.id, { note: e.target.value })
})

// 去過了：重新產生卡片後，把焦點放回同一個戳章；蓋上去時播放動畫
tripListEl.addEventListener('change', (e) => {
	if (e.target.dataset.action !== 'visited') return
	const { id } = e.target
	changeTrip(e.target.closest('.trip-card').dataset.id, { visited: e.target.checked })
	renderTrips(getTrips())
	const input = document.getElementById(id)
	input?.focus()
	if (input?.checked) playStamp(input.nextElementSibling)
})

// 刪除：先打開確認視窗，按下「刪除」才真的刪掉
let deletingId = null // 正在確認要不要刪除的行程

tripListEl.addEventListener('click', (e) => {
	if (e.target.dataset.action !== 'delete') return
	deletingId = e.target.closest('.trip-card').dataset.id
	const trip = getTrips().find((item) => item.id === deletingId)
	if (!trip) {
		renderTrips(getTrips()) // 已經在別的分頁刪掉了
		return
	}
	document.querySelector('#deleteTripText').textContent = `${formatTripDate(trip.date)}：${trip.stops.map((stop) => stop.name).join('、')}`
	bootstrap.Modal.getOrCreateInstance(deleteTripModalEl).show()
})

document.querySelector('#confirmDeleteBtn').addEventListener('click', () => {
	if (updateTrips(getTrips().filter((trip) => trip.id !== deletingId))) renderTrips(getTrips())
	bootstrap.Modal.getInstance(deleteTripModalEl).hide()
})

// 確認視窗關閉後：取消就回到原本的刪除按鈕，刪掉了就回到標題
deleteTripModalEl.addEventListener('hidden.bs.modal', () => {
	const deleteBtn = tripListEl.querySelector(`[data-id="${deletingId}"] [data-action="delete"]`)
	const target = deleteBtn || document.querySelector('#tripsTitle')
	target.focus({ preventScroll: true })
})

// 在另一個分頁改了行程，這裡也跟著更新
window.addEventListener('storage', (e) => {
	if (e.key === TRIPS_KEY) renderTrips(getTrips())
})

// 重新載入按鈕是動態產生的，所以監聽外層（事件委派）
spotStatusEl.addEventListener('click', (e) => {
	if (e.target.closest('[data-action="retry"]')) init()
})

initTripDate()
renderTrips(getTrips()) // 我的行程存在瀏覽器裡，不用等景點資料
init()
