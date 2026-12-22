// 一日遊：計算距離、挑選附近景點、排出順序（只負責計算，不處理畫面）
const MAX_STOPS = 3 // 一天最多幾站
const NEAR_KM = 10 // 優先推薦的範圍（公里）
const MAX_KM = 15 // 附近景點不夠時，最遠找到這裡
const MIN_GAP_KM = 0.5 // 兩站太近通常是同一個地方，所以至少要相距 500 公尺

// 兩個景點的直線距離（公里）：地球是圓的，所以用 Haversine 公式計算
function getDistance(a, b) {
	const toRad = (degree) => (degree * Math.PI) / 180
	const dLat = toRad(b.lat - a.lat)
	const dLon = toRad(b.lon - a.lon)
	const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2
	return 2 * 6371 * Math.asin(Math.sqrt(h))
}

// 能不能和目前的行程搭配：沒有公告、有介紹，而且和每一站的類型不同、距離不會太近
function canJoin(spot, stops) {
	if (spot.notice || !spot.description) return false
	return stops.every((stop) => stop.type !== spot.type && getDistance(stop, spot) >= MIN_GAP_KM)
}

// 找出可以加入的景點，並依推薦順序排好
// km 是離「最遠的那一站」多遠：和每一站都近，才不會繞遠路
function getCandidates(stops, allSpots) {
	return allSpots
		.map((spot) => ({ spot, km: Math.max(...stops.map((stop) => getDistance(stop, spot))) }))
		.filter(({ spot, km }) => km <= MAX_KM && canJoin(spot, stops))
		.sort((a, b) => {
			// 依序比較：10 公里內優先 → 精選優先 → 距離近的優先
			const aFar = a.km > NEAR_KM
			const bFar = b.km > NEAR_KM
			if (aFar !== bFar) return aFar ? 1 : -1
			if (a.spot.featured !== b.spot.featured) return a.spot.featured ? -1 : 1
			return a.km - b.km
		})
		.map(({ spot }) => spot)
}

// 第一站固定，其他站由近到遠排列
function sortStops([first, ...others]) {
	others.sort((a, b) => getDistance(first, a) - getDistance(first, b))
	return [first, ...others]
}

// 加一站：加入最推薦的景點，找不到就維持原樣
function addStop(stops, allSpots) {
	const next = getCandidates(stops, allSpots)[0]
	return next ? sortStops([...stops, next]) : stops
}

// 換一個：換成推薦順序中的下一個，換到最後一個再從頭開始
function swapStop(stops, index, allSpots) {
	const others = stops.filter((stop, i) => i !== index)
	const candidates = getCandidates(others, allSpots)
	const nextIndex = (candidates.indexOf(stops[index]) + 1) % candidates.length
	return sortStops([...others, candidates[nextIndex]])
}

// 排一日遊：從第一站開始，一站一站加到上限
function planDayTrip(first, allSpots) {
	let stops = [first]
	for (let i = 1; i < MAX_STOPS; i++) stops = addStop(stops, allSpots)
	return stops
}
