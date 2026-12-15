import React, { useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import api from "../utils/api";
import { formatWeight } from "../utils/formatters";

const ReportsPage = () => {
  const [categoryDistribution, setCategoryDistribution] = useState([]);
  const [deadStock, setDeadStock] = useState([]);
  const [stockAging, setStockAging] = useState([]);
  const [loading, setLoading] = useState(false);
  const [monthlySales, setMonthlySales] = useState([]);
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [isCompact, setIsCompact] = useState(() => window.innerWidth < 1280);

  useEffect(() => {
    fetchReportData();
    fetchMonthlySales();
  }, [selectedMonth, selectedYear]);

  useEffect(() => {
    const updateViewport = () => setIsCompact(window.innerWidth < 1280);
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);

  const fetchMonthlySales = async () => {
    try {
      const res = await api.get(
        `/analytics/monthly-sales?month=${selectedMonth}&year=${selectedYear}`,
      );

      const rawData = res.data;

      const transformed = [];

      for (let day = 1; day <= 31; day++) {
        const row = { day };

        categoryKeys.forEach((category) => {
          row[category] = 0;
        });

        transformed.push(row);
      }

      rawData.forEach((item) => {
        const day = item._id.day;
        const category = item._id.category;

        transformed[day - 1][category] = item.salesCount;
      });

      setMonthlySales(transformed);
    } catch (error) {
      console.error("Error fetching monthly sales:", error);
    }
  };

  const fetchReportData = async () => {
    try {
      setLoading(true);
      const [categoryRes, deadStockRes, stockAgingRes] = await Promise.all([
        api.get("/analytics/category"),
        api.get("/analytics/dead-stock"),
        api.get("/analytics/stock-aging"),
      ]);

      setCategoryDistribution(categoryRes.data.distribution || []);
      setDeadStock(deadStockRes.data.deadStock || []);
      setStockAging(stockAgingRes.data.stockAging || []);
    } catch (error) {
      console.error("Error fetching report data:", error);
    } finally {
      setLoading(false);
    }
  };

  const COLORS = [
    "#D4AF37",
    "#1F2937",
    "#F4C2C2",
    "#FF9AA2",
    "#7C3AED",
    "#B8860B",
    "#2563EB",
  ];

  const categoryKeys = [
    "Earrings",
    "Gents Ring",
    "Ladies Ring",
    "Baby Rings",
    "Couple Ring",
    "God Ring",
    "Bracelets",
  ];

  return (
    <div className="space-y-4 md:space-y-6">
      <h1 className="text-lg md:text-2xl lg:text-3xl font-bold text-matte-black">
        📊 Reports
      </h1>

      {/* Monthly Sales Analytics */}
      <div className="bg-white rounded-lg shadow p-4 md:p-6">
        <h2 className="text-lg md:text-xl font-bold mb-4">
          📈 Monthly Sales Analytics
        </h2>

        <div className="mb-4 flex flex-col gap-3 sm:flex-row">
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(Number(e.target.value))}
            className="w-full rounded-lg border px-4 py-2 sm:w-auto"
          >
            <option value={1}>JANUARY</option>
            <option value={2}>FEBRUARY</option>
            <option value={3}>MARCH</option>
            <option value={4}>APRIL</option>
            <option value={5}>MAY</option>
            <option value={6}>JUNE</option>
            <option value={7}>JULY</option>
            <option value={8}>AUGUST</option>
            <option value={9}>SEPTEMBER</option>
            <option value={10}>OCTOBER</option>
            <option value={11}>NOVEMBER</option>
            <option value={12}>DECEMBER</option>
          </select>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="w-full rounded-lg border px-4 py-2 sm:w-auto"
          >
            <option value={2026}>2026</option>
          </select>
        </div>

        <ResponsiveContainer width="100%" height={isCompact ? 300 : 400}>
          <BarChart data={monthlySales}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis
              dataKey="day"
              tick={{ fontSize: isCompact ? 10 : 12 }}
              angle={isCompact ? -45 : 0}
              textAnchor={isCompact ? "end" : "middle"}
              height={isCompact ? 50 : 30}
            />
            <YAxis tick={{ fontSize: isCompact ? 10 : 12 }} />
            <Tooltip />
            {!isCompact && <Legend />}

            {categoryKeys.map((category, index) => (
              <Bar
                key={category}
                dataKey={category}
                stackId="a"
                fill={COLORS[index % COLORS.length]}
                barSize={isCompact ? 12 : 20}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Category Distribution */}
      <div className="bg-white rounded-lg shadow p-4 md:p-6">
        <h2 className="text-sm md:text-lg lg:text-xl font-bold text-matte-black mb-3 md:mb-4">
          📦 Category Distribution
        </h2>
        {loading ? (
          <div className="text-center py-12 text-xs md:text-sm">Loading...</div>
        ) : categoryDistribution.length > 0 ? (
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={categoryDistribution}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="_id" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="count" fill="#D4AF37" name="Count" />
              <Bar dataKey="totalNetWeight" fill="#2A2A2A" name="Net Weight" />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="text-center py-12 text-xs md:text-sm text-gray-600">
            No data available
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
        {/* Dead Stock */}
        <div className="bg-white rounded-lg shadow p-4 md:p-6">
          <h2 className="mb-2 flex flex-col gap-1 text-sm font-bold text-matte-black sm:flex-row sm:items-center sm:justify-between md:mb-4 md:text-lg">
            ⚠️ Dead Stock Report
            <p className="text-sm md:text-lg">
              📊 Total: {deadStock.length} product
              {deadStock.length !== 1 ? "s" : ""}
            </p>
          </h2>
          {deadStock.length > 0 ? (
            <div className="overflow-x-auto">
              <div className="max-h-[200px] overflow-y-auto border rounded-lg">
                <table className="w-full text-xs md:text-sm">
                  <thead className="bg-gray-100 sticky top-0 z-10">
                    <tr>
                      <th className="px-2 md:px-4 py-2 text-left">Code</th>
                      <th className="px-2 md:px-4 py-2 text-left">Category</th>
                      <th className="px-2 md:px-4 py-2 text-left">Gross Wt.</th>
                      <th className="px-2 md:px-4 py-2 text-left">Net Wt.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deadStock.slice(0, 10).map((product) => (
                      <tr
                        key={product._id}
                        className="border-t hover:bg-gray-50"
                      >
                        <td className="px-2 md:px-4 py-2 font-semibold text-gold">
                          {product.productCode}
                        </td>
                        <td className="px-2 md:px-4 py-2 text-xs md:text-sm truncate">
                          {product.category}
                        </td>
                        <td className="px-2 md:px-4 py-2">
                          {product.weight?.gross}g
                        </td>
                        <td className="px-2 md:px-4 py-2">
                          {product.weight?.net}g
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {deadStock.length > 10 && (
                <p className="text-xs md:text-sm text-gray-600 mt-2">
                  ... and {deadStock.length - 10} more
                </p>
              )}
            </div>
          ) : (
            <div className="text-center py-8 text-xs md:text-sm text-gray-600">
              ✓ No dead stock found
            </div>
          )}
        </div>

        {/* Fast Moving */}
        {/* <div className="bg-white rounded-lg shadow p-4 md:p-6">
          <h2 className="text-sm md:text-lg font-bold text-matte-black mb-2 md:mb-4">
            🔥 Fast Moving Products
            <span className="text-xs md:text-sm font-normal text-gray-600 ml-2 block md:inline">
              (Last 30 days)
            </span>
          </h2>
          {fastMoving.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs md:text-sm">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="px-2 md:px-4 py-2 text-left">Product Code</th>
                    <th className="px-2 md:px-4 py-2 text-left">Product Category</th>
                    <th className="px-2 md:px-4 py-2 text-left">Sales</th>
                  </tr>
                </thead>
                <tbody>
                  {fastMoving.map((item, index) => (
                    <tr key={index} className="border-t hover:bg-gray-50">
                      <td className="px-2 md:px-4 py-2 font-semibold text-gold">
                        {item.productCode}
                      </td>
                      <td className="px-2 md:px-4 py-2 font-semibold">
                        {item.category}
                      </td>
                      <td className="px-2 md:px-4 py-2">
                        <span className="bg-blue-100 text-blue-800 px-2 md:px-3 py-1 rounded-full text-xs font-semibold">
                          {item.count} 💰
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-8 text-xs md:text-sm text-gray-600">
              No fast-moving products found
            </div>
          )}
        </div> */}

        {/* Stock Aging */}
        <div className="bg-white rounded-lg shadow p-4 md:p-6">
          <h2 className="mb-2 flex flex-col gap-1 text-sm font-bold text-matte-black sm:flex-row sm:items-center sm:justify-between md:mb-4 md:text-lg">
            ⏳ Stock Aging
            {/* <span className="text-xs md:text-sm font-normal text-gray-600 ml-2">
              (Oldest inventory first)
            </span> */}
            <p className="text-sm md:text-lg">
              📊 Total: {stockAging.length} product
              {stockAging.length !== 1 ? "s" : ""}
            </p>
          </h2>

          {stockAging.length > 0 ? (
            <div className="overflow-x-auto">
              <div className="max-h-[200px] overflow-y-auto border rounded-lg">
                <table className="w-full text-xs md:text-sm">
                  <thead className="bg-gray-100 sticky top-0 z-10">
                    <tr>
                      <th className="px-2 md:px-4 py-2 text-left">
                        Product Code
                      </th>

                      <th className="px-2 md:px-4 py-2 text-left">Category</th>

                      <th className="px-2 md:px-4 py-2 text-left">Gross Wt.</th>

                      <th className="px-2 md:px-4 py-2 text-left">Days</th>
                    </tr>
                  </thead>

                  <tbody>
                    {/* {stockAging.slice(0, 10).map((item) => ( */}
                    {stockAging.map((item) => (
                      <tr key={item._id} className="border-t hover:bg-gray-50">
                        <td className="px-2 md:px-4 py-2 font-semibold text-gold">
                          {item.productCode}
                        </td>

                        <td className="px-2 md:px-4 py-2">{item.category}</td>

                        <td className="px-2 md:px-4 py-2">
                          {formatWeight(item.grossWeight)}
                        </td>

                        <td className="px-2 md:px-4 py-2">
                          <span
                            className={`px-2 py-1 rounded-full text-xs font-semibold ${
                              item.daysInStock > 180
                                ? "bg-red-100 text-red-800"
                                : item.daysInStock > 90
                                  ? "bg-orange-100 text-orange-800"
                                  : "bg-green-100 text-green-800"
                            }`}
                          >
                            {item.daysInStock} Days
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* {stockAging.length > 10 && (
                <p className="text-xs md:text-sm text-gray-600 mt-2">
                  ... and {stockAging.length - 10} more
                </p>
              )} */}
            </div>
          ) : (
            <div className="text-center py-8 text-xs md:text-sm text-gray-600">
              No aging inventory found
            </div>
          )}
        </div>
      </div>

      {/* Export Options */}
      <div className="bg-white rounded-lg shadow p-4 md:p-6">
        <h2 className="text-sm md:text-lg font-bold text-matte-black mb-3 md:mb-4">
          ⬇️ Export Reports (*In developing)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 md:gap-4">
          <button className="border-2 border-gold text-gold font-semibold py-2 rounded-lg hover:bg-gold hover:text-matte-black transition text-xs md:text-sm">
            📊 Inventory
          </button>
          <button className="border-2 border-gold text-gold font-semibold py-2 rounded-lg hover:bg-gold hover:text-matte-black transition text-xs md:text-sm">
            💰 Sales
          </button>
          <button className="border-2 border-gold text-gold font-semibold py-2 rounded-lg hover:bg-gold hover:text-matte-black transition text-xs md:text-sm">
            📈 Analytics
          </button>
        </div>
      </div>
    </div>
  );
};

export default ReportsPage;
