// 一日遊：計算距離、挑選附近景點與餐廳、排出順序（只負責計算，不處理畫面）
const MAX_STOPS = 3 // 一天最多幾站
const NEAR_KM = 10 // 優先推薦的範圍（公里）
const MAX_KM = 15 // 附近景點不夠時，最遠找到這裡
const MIN_GAP_KM = 0.5 // 兩站太近通常是同一個地方，所以至少要相距 500 公尺
const FAR_ROAD_M = 1000 // 離道路超過 1 公里的景點，要提醒車子開不到
const RESTAURANT_KM = 3 // 餐廳最遠找到幾公里
const RESTAURANT_PAGE_SIZE = 3 // 一批列幾家餐廳

// 兩個景點的直線距離（公里）：地球是圓的，所以用 Haversine 公式計算
function getDistance(a, b) {
	const toRad = (degree) => (degree * Math.PI) / 180
	const dLat = toRad(b.lat - a.lat)
	const dLon = toRad(b.lon - a.lon)
	const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2
	return 2 * 6371 * Math.asin(Math.sqrt(h))
}

// 能不能和目前的行程搭配：不用搭船（noTrip）、不是墓園類（noPick）、沒有公告、有介紹，而且和每一站的類型不同、距離不會太近
// 夜市和夜景（night）只能當最後一站，所以一天最多一個
function canJoin(spot, stops) {
	if (spot.noTrip || spot.noPick || spot.notice || !spot.description) return false
	if (spot.night && stops.some((stop) => stop.night)) return false
	return stops.every((stop) => stop.type !== spot.type && getDistance(stop, spot) >= MIN_GAP_KM)
}

// 找出可以加入的景點，並依推薦順序排好
// km 是離「最遠的那一站」多遠：和每一站都近，才不會繞遠路
function getCandidates(stops, allSpots) {
	return allSpots
		.map((spot) => ({ spot, km: Math.max(...stops.map((stop) => getDistance(stop, spot))) }))
		.filter(({ spot, km }) => km <= MAX_KM && canJoin(spot, stops))
		.sort((a, b) => {
			// 依序比較：避開天氣不建議的 → 10 公里內優先 → 精選優先 → 距離近的優先
			const aBad = isBadWeather(a.spot)
			const bBad = isBadWeather(b.spot)
			if (aBad !== bBad) return aBad ? 1 : -1
			const aFar = a.km > NEAR_KM
			const bFar = b.km > NEAR_KM
			if (aFar !== bFar) return aFar ? 1 : -1
			if (a.spot.featured !== b.spot.featured) return a.spot.featured ? -1 : 1
			return a.km - b.km
		})
		.map(({ spot }) => spot)
}

// 排順序：使用者選的景點（chosen）當第一站，其他站由近到遠
// 夜市和夜景傍晚後才適合去，固定放最後；如果 chosen 就是夜市，前面的站改成由遠到近，慢慢靠近它
function sortStops(stops, chosen) {
	const getOrder = (stop) => {
		if (stop.night) return Infinity
		if (stop === chosen) return -1
		return chosen.night ? -getDistance(chosen, stop) : getDistance(chosen, stop)
	}
	return [...stops].sort((a, b) => getOrder(a) - getOrder(b))
}

// 加一站：加入最推薦的景點，找不到就維持原樣
function addStop(stops, chosen, allSpots) {
	const next = getCandidates(stops, allSpots)[0]
	return next ? sortStops([...stops, next], chosen) : stops
}

// 換一個：換成推薦順序中的下一個，換到最後一個再從頭開始
function swapStop(stops, index, chosen, allSpots) {
	const others = stops.filter((stop, i) => i !== index)
	const candidates = getCandidates(others, allSpots)
	const nextIndex = (candidates.indexOf(stops[index]) + 1) % candidates.length
	return sortStops([...others, candidates[nextIndex]], chosen)
}

// 排一日遊：從使用者選的景點開始，一站一站加到上限
function planDayTrip(chosen, allSpots) {
	let stops = [chosen]
	for (let i = 1; i < MAX_STOPS; i++) stops = addStop(stops, chosen, allSpots)
	return stops
}

// 可以抽籤的景點：排除要搭船、墓園類、有公告、沒介紹的
// 再避開夜市和夜景（不適合當第一站）、天氣不建議的；避開後一個都不剩時才放進來
function getDrawPool(list) {
	const pool = list.filter((spot) => canJoin(spot, []))
	const daytime = pool.filter((spot) => !spot.night)
	const choices = daytime.length > 0 ? daytime : pool
	const suitable = choices.filter((spot) => !isBadWeather(spot))
	return suitable.length > 0 ? suitable : choices
}

// 有哪些走法可以比較，數字是第幾站（從 0 開始）；stops 已經用 sortStops 排過
function getDrivingOrders(stops, chosen) {
	if (stops.length === 2) return [[0, 1]]
	if (chosen.night) return [[0, 1, 2], [1, 0, 2]] // 選的是夜市：固定最後，前兩站可以對調
	if (stops[2].night) return [[0, 1, 2]] // 第一站和最後一站都固定，只有一種走法
	return [[0, 1, 2], [0, 2, 1]] // 第一站固定，後兩站可以對調
}

// 開車的走法：比較每一種走法，選總時間較短的
function planDriving(stops, chosen, { durations, distances, roadDistances }) {
	const orders = getDrivingOrders(stops, chosen)
	const plans = orders.map((order) => {
		// 把順序拆成一段一段，例如 [0, 2, 1] 會變成 0→2 和 2→1
		const legs = order.slice(1).map((to, i) => {
			const from = order[i]
			// 秒換成分鐘，不到 1 分鐘算 1 分鐘
			const minutes = Math.max(1, Math.round(durations[from][to] / 60))
			return { minutes, km: distances[from][to] / 1000 }
		})
		return {
			stops: order.map((i) => stops[i]),
			legs,
			totalMinutes: legs.reduce((sum, leg) => sum + leg.minutes, 0),
			farStops: stops.filter((stop, i) => roadDistances[i] > FAR_ROAD_M),
			isCompared: orders.length > 1, // 有比較過才能說「較省時」
		}
	})
	return plans.reduce((best, plan) => (plan.totalMinutes < best.totalMinutes ? plan : best))
}

// 找餐廳用的中心：第 2 站通常接近中午；只有一站，或第 2 站是夜市、夜景時，就用第一站
function getLunchStop(stops) {
	return stops[1] && !stops[1].night ? stops[1] : stops[0]
}

// 附近餐廳：有熱門標籤的優先，其次是距離近的
function getNearbyRestaurants(center, restaurants) {
	return restaurants
		.map((restaurant) => ({ ...restaurant, km: getDistance(center, restaurant) }))
		.filter(({ km }) => km <= RESTAURANT_KM)
		.sort((a, b) => {
			const aHot = a.tags.length > 0
			const bHot = b.tags.length > 0
			if (aHot !== bHot) return aHot ? -1 : 1
			return a.km - b.km
		})
}

// 把排好的一日遊變成要存檔的行程；景點只留下畫面和路線會用到的欄位
function createTrip(stops, date, mode) {
	return {
		id: String(Date.now()),
		date,
		mode,
		stops: stops.map(({ id, name, city, town, type, lat, lon }) => ({ id, name, city, town, type, lat, lon })),
		note: '',
		visited: false,
	}
}

// 是不是同一組景點：順序不同也算同一組
function isSameTrip(stopsA, stopsB) {
	const getKey = (stops) => stops.map((stop) => stop.id).sort().join()
	return getKey(stopsA) === getKey(stopsB)
}
