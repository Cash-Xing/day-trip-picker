// 資料：負責用 Axios 讀取景點
async function getSpots() {
	const res = await axios.get('./data/spots.json')
	return res.data
}
