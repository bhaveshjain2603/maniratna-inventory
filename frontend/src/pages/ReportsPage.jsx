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
  PieChart,
  Pie,
  Cell,
} from "recharts";
import api from "../utils/api";

const ReportsPage = () => {
  const [categoryDistribution, setCategoryDistribution] = useState([]);
  const [stockAging, setStockAging] = useState([]);
  const [agingFilter, setAgingFilter] = useState("all");
  const visibleAging = agingFilter === "dead" ? stockAging.filter((item) => item.isDeadStock) : stockAging;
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
      const [categoryRes, stockAgingRes] = await Promise.all([
        api.get("/analytics/category"),
        api.get("/analytics/stock-aging"),
      ]);

      setCategoryDistribution(categoryRes.data.distribution || []);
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
  const categoryColors = [
    "#D4AF37", "#2563EB", "#16A34A", "#DC2626", "#7C3AED", "#0891B2",
    "#EA580C", "#DB2777", "#475569", "#65A30D", "#9333EA", "#0F766E",
    "#A16207", "#4F46E5", "#BE123C", "#0369A1",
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
          <div className="grid items-center gap-4 md:grid-cols-2">
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie data={categoryDistribution} dataKey="count" nameKey="_id"
                  cx="50%" cy="50%" outerRadius="85%" paddingAngle={1}>
                  {categoryDistribution.map((entry, index) => (
                    <Cell key={entry._id} fill={categoryColors[index % categoryColors.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => [`${value} products`, "Count"]} />
              </PieChart>
            </ResponsiveContainer>
            <ul className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
              {categoryDistribution.map((entry, index) => (
                <li key={entry._id} className="flex items-center gap-2">
                  <span className="h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: categoryColors[index % categoryColors.length] }} />
                  <span>{entry._id || "Uncategorized"}</span>
                  <span className="ml-auto font-semibold">{entry.count}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="text-center py-12 text-xs md:text-sm text-gray-600">
            No data available
          </div>
        )}
      </div>

      <section className="bg-white rounded-lg shadow p-4 md:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-matte-black">Stock Aging</h2>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-semibold">Total: {visibleAging.length} products</span>
            <select value={agingFilter} onChange={(event) => setAgingFilter(event.target.value)}
              className="rounded-lg border px-3 py-2 text-sm">
              <option value="all">All stock</option>
              <option value="dead">Dead stock</option>
            </select>
          </div>
        </div>
        <div className="max-h-[400px] overflow-auto rounded-lg border">
          <table className="w-full min-w-[700px] text-sm">
            <thead className="sticky top-0 z-10 bg-gray-100">
              <tr>{['Product Code', 'Category', 'Gross Weight', 'Stone Weight', 'Tag Weight', 'Net Weight', 'Days'].map((heading) =>
                <th key={heading} className="px-3 py-2 text-center first:text-left">{heading}</th>)}</tr>
            </thead>
            <tbody>{visibleAging.map((item) => <tr key={item._id} className="border-t hover:bg-gray-50">
              <td className="px-3 py-2 font-semibold text-gold">{item.factoryTagNumber || item.productCode}</td>
              <td className="px-3 py-2 text-center">{item.category}</td>
              {[item.grossWeight, item.stoneWeight, item.tagWeight, item.netWeight].map((value, index) =>
                <td key={index} className="px-3 py-2 text-center">{Number(value || 0).toFixed(3)} g</td>)}
              <td className="px-3 py-2 text-center">{item.daysInStock} days</td>
            </tr>)}</tbody>
          </table>
          {!visibleAging.length && <p className="p-6 text-center text-sm text-gray-600">No matching stock found</p>}
        </div>
      </section>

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
