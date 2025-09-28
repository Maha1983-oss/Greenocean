import { useState } from 'react';
import { Upload, CheckCircle, AlertCircle, RefreshCw, X, FileText, Download } from 'lucide-react';

export default function OrderUnifier() {
  const [shopifyFile, setShopifyFile] = useState(null);
  const [tiktokFile, setTiktokFile] = useState(null);
  const [subscriptionFile, setSubscriptionFile] = useState(null);
  const [plFile, setPlFile] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [status, setStatus] = useState(null);
  const [downloadLinks, setDownloadLinks] = useState(null);
  const [dashboardData, setDashboardData] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [showPLMapping, setShowPLMapping] = useState(false);
  const [plMappings, setPlMappings] = useState({});
  const [showDrillDown, setShowDrillDown] = useState(false);
  const [drillDownData, setDrillDownData] = useState(null);

  const handleFileUpload = (event, platform) => {
    const file = event.target.files[0];
    if (file && file.name.toLowerCase().endsWith('.csv')) {
      if (platform === 'shopify') setShopifyFile(file);
      else if (platform === 'tiktok') setTiktokFile(file);
      else if (platform === 'subscription') setSubscriptionFile(file);
      else if (platform === 'pl') setPlFile(file);
      setStatus(null);
    } else {
      setStatus({ type: 'error', message: 'Please upload a valid CSV file' });
    }
  };

  const standardizeProductName = (rawName) => {
    const name = String(rawName).toLowerCase().trim();
    if (name.includes('28')) return '28-Pouch Pack';
    else if (name.includes('14')) return '14-Pouch Pack';
    else if (name.includes('7')) return '7-Pouch Pack';
    return rawName;
  };

  const autoClassifyPLLineItem = (lineItem) => {
    const name = String(lineItem).toLowerCase().trim();
    if (name.includes('shopify') && (name.includes('sales') || name.includes('income'))) return 'Shopify - Income';
    if (name.includes('shopify') && (name.includes('discount') || name.includes('refund'))) return 'Shopify - Discounts/Refunds';
    if (name.includes('tiktok')) return name.includes('discount') ? 'TikTok - Discounts/Refunds' : 'TikTok - Income';
    if (name.includes('other income')) return 'Other Income';
    if (name.includes('cost of goods') || name.includes('cogs')) return 'Cost of Goods Sold';
    if (name.includes('merchant') || name.includes('platform') || name.includes('fee')) return 'Merchant and Platform Fees';
    if (name.includes('inward') && name.includes('ship')) return 'Inward Shipping';
    if (name.includes('outward') && name.includes('ship')) return 'Outward Shipping';
    if (name.includes('shipping')) return 'Outward Shipping';
    if (name.includes('marketing') || name.includes('advertising')) return 'Marketing Expenses';
    if (name.includes('depreciation')) return 'Depreciation';
    if (name.includes('interest')) return 'Interest';
    if (name.includes('tax') && !name.includes('sales tax')) return 'Taxes';
    if (name.includes('operating') || name.includes('expense')) return 'Operating Expenses';
    return 'Uncategorized';
  };

  const normalizeShopify = (data) => data.map(row => ({
    Order_ID: row['Name'] || '',
    Created_At: row['Created at'] || '',
    Total: parseFloat(String(row['Total'] || '0').replace(/[^0-9.-]/g, '')) || 0,
    Product_Name: standardizeProductName(row['Lineitem name'] || ''),
    Quantity: parseInt(row['Lineitem quantity'] || '0') || 0,
    Platform: 'Shopify',
    Year: row['Created at'] ? new Date(row['Created at']).getFullYear() : '',
    Month: row['Created at'] ? new Date(row['Created at']).toLocaleString('default', { month: 'long' }) : ''
  }));

  const normalizeTikTok = (data) => data.map(row => ({
    Order_ID: row['Order ID'] || '',
    Created_At: row['Created Time'] || '',
    Total: parseFloat(String(row['Order Amount'] || '0').replace(/[^0-9.-]/g, '')) || 0,
    Product_Name: standardizeProductName(row['Seller SKU'] || ''),
    Quantity: parseInt(row['Quantity'] || '0') || 0,
    Platform: 'TikTok',
    Year: row['Created Time'] ? new Date(row['Created Time']).getFullYear() : '',
    Month: row['Created Time'] ? new Date(row['Created Time']).toLocaleString('default', { month: 'long' }) : ''
  }));

  const buildKPIs = (data) => {
    const totalRevenue = data.reduce((sum, row) => sum + (row.Total || 0), 0);
    const byPlatform = {};
    data.forEach(row => {
      if (!byPlatform[row.Platform]) byPlatform[row.Platform] = { revenue: 0, units: 0, orders: 0 };
      byPlatform[row.Platform].revenue += row.Total || 0;
      byPlatform[row.Platform].units += row.Quantity || 0;
      byPlatform[row.Platform].orders += 1;
    });
    const topProducts = {};
    data.forEach(row => {
      const product = row.Product_Name || 'Unknown';
      if (!topProducts[product]) topProducts[product] = { revenue: 0, units: 0 };
      topProducts[product].revenue += row.Total || 0;
      topProducts[product].units += row.Quantity || 0;
    });
    return {
      summary: { totalRevenue, totalOrders: data.length, totalUnits: data.reduce((sum, row) => sum + (row.Quantity || 0), 0) },
      byPlatform,
      topProducts: Object.entries(topProducts).map(([name, data]) => ({ product: name, ...data })).sort((a, b) => b.revenue - a.revenue).slice(0, 50)
    };
  };

  const buildMonthlyMetrics = (subscriptionData) => {
    const monthlyData = {};
    subscriptionData.forEach(sub => {
      const orderPlacedDate = sub['order placed date'];
      if (orderPlacedDate) {
        const date = new Date(orderPlacedDate);
        if (!isNaN(date.getTime())) {
          const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
          if (!monthlyData[month]) monthlyData[month] = { newSubs: 0, cancelled: 0, paused: 0, revenue: 0 };
          monthlyData[month].newSubs++;
          monthlyData[month].revenue += parseFloat(sub.total_subscription_revenue) || 0;
        }
      }
    });
    const metrics = [];
    let runningTotal = 0;
    Object.keys(monthlyData).sort().forEach(month => {
      const data = monthlyData[month];
      runningTotal += data.newSubs - data.cancelled - data.paused;
      metrics.push({
        Month: month,
        NewSubs: data.newSubs,
        Cancelled: data.cancelled,
        Paused: data.paused,
        Active: runningTotal,
        Revenue: data.revenue.toFixed(2)
      });
    });
    return metrics;
  };

  const buildCohortAnalysis = (subscriptionData) => {
    const cohorts = {};
    subscriptionData.forEach(sub => {
      const date = new Date(sub['order placed date']);
      if (isNaN(date.getTime())) return;
      const cohortMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      if (!cohorts[cohortMonth]) cohorts[cohortMonth] = [];
      cohorts[cohortMonth].push({ status: sub.status, totalRevenue: parseFloat(sub.total_subscription_revenue) || 0 });
    });
    return Object.keys(cohorts).sort().map(cohortMonth => {
      const cohortSubs = cohorts[cohortMonth];
      const cohortSize = cohortSubs.length;
      const activeAt30 = cohortSubs.filter(sub => sub.status === 'Active').length;
      const retention30 = cohortSize > 0 ? ((activeAt30 / cohortSize) * 100).toFixed(1) : '0.0';
      const totalRevenue = cohortSubs.reduce((sum, sub) => sum + sub.totalRevenue, 0);
      return { CohortMonth: cohortMonth, CohortSize: cohortSize, Retention30: retention30, TotalRevenue: totalRevenue.toFixed(2) };
    });
  };

  const handleProcess = async () => {
    if (!shopifyFile && !tiktokFile && !subscriptionFile && !plFile) {
      setStatus({ type: 'error', message: 'Please upload at least one file' });
      return;
    }
    setProcessing(true);
    setStatus({ type: 'info', message: 'Processing...' });
    try {
      const Papa = await import('papaparse');
      let masterData = [];
      let subscriptionData = null;
      let plData = null;
      if (shopifyFile) {
        const text = await shopifyFile.text();
        masterData = [...masterData, ...normalizeShopify(Papa.parse(text, { header: true, skipEmptyLines: true }).data)];
      }
      if (tiktokFile) {
        const text = await tiktokFile.text();
        masterData = [...masterData, ...normalizeTikTok(Papa.parse(text, { header: true, skipEmptyLines: true }).data)];
      }
      if (subscriptionFile) {
        subscriptionData = Papa.parse(await subscriptionFile.text(), { header: true, skipEmptyLines: true }).data;
      }
      if (plFile) {
        const parsed = Papa.parse(await plFile.text(), { header: true, skipEmptyLines: true });
        plData = parsed.data.filter(row => row[parsed.meta.fields[0]]?.trim() && row[parsed.meta.fields[0]].toLowerCase() !== 'distribution account');
        const accountColumn = parsed.meta.fields[0];
        const mappings = {};
        plData.forEach(row => {
          const lineItem = row[accountColumn];
          if (lineItem?.trim() && !mappings[lineItem]) mappings[lineItem] = autoClassifyPLLineItem(lineItem);
        });
        plData.accountColumn = accountColumn;
        setPlMappings(mappings);
      }
      const kpis = masterData.length > 0 ? buildKPIs(masterData) : null;
      const csvUrl = URL.createObjectURL(new Blob([masterData.length > 0 ? Papa.unparse(masterData) : ''], { type: 'text/csv' }));
      setDownloadLinks({ csv: csvUrl });
      setDashboardData({
        masterData,
        kpis,
        subscriptionData,
        monthlyMetrics: subscriptionData ? buildMonthlyMetrics(subscriptionData) : null,
        cohortAnalysis: subscriptionData ? buildCohortAnalysis(subscriptionData) : null,
        plData
      });
      setStatus({ type: 'success', message: 'Processing complete!' });
      setProcessing(false);
      if (plFile && plData) setShowPLMapping(true);
    } catch (error) {
      setProcessing(false);
      setStatus({ type: 'error', message: `Error: ${error.message}` });
    }
  };

  const formatCurrency = (amount) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount || 0);

  const handleDrillDown = (category, month, amount) => {
    if (!dashboardData.plData || amount === 0) return;
    const accountColumn = dashboardData.plData.accountColumn;
    const breakdown = [];
    dashboardData.plData.forEach(row => {
      const lineItem = row[accountColumn];
      if (!lineItem) return;
      if ((plMappings[lineItem] || 'Uncategorized') === category) {
        const value = parseFloat(String(row[month] || '0').replace(/[^0-9.-]/g, '')) || 0;
        if (value !== 0) breakdown.push({ lineItem, amount: value });
      }
    });
    setDrillDownData({ category, month, total: amount, breakdown });
    setShowDrillDown(true);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 p-8">
      <div className="max-w-6xl mx-auto">
        <div className="bg-white rounded-2xl shadow-xl p-8 mb-6">
          <div className="flex items-center gap-3">
            <FileText className="w-8 h-8 text-indigo-600" />
            <h1 className="text-3xl font-bold text-gray-800">Order Unifier</h1>
          </div>
        </div>
        <div className="grid md:grid-cols-2 gap-6 mb-6">
          {[
            { platform: 'shopify', label: 'Shopify Orders', file: shopifyFile },
            { platform: 'tiktok', label: 'TikTok Orders', file: tiktokFile },
            { platform: 'subscription', label: 'Subscriptions', file: subscriptionFile },
            { platform: 'pl', label: 'P&L (QuickBooks)', file: plFile }
          ].map(({ platform, label, file }) => (
            <div key={platform} className={`bg-white rounded-xl shadow-lg p-6 border-2 ${file ? 'border-green-400' : 'border-gray-200'}`}>
              <h3 className="text-lg font-semibold mb-4">{label}</h3>
              {!file ? (
                <label className="cursor-pointer block">
                  <input type="file" accept=".csv" onChange={(e) => handleFileUpload(e, platform)} className="hidden" />
                  <div className="border-2 border-dashed border-indigo-300 rounded-lg p-6 text-center hover:bg-indigo-50">
                    <Upload className="w-10 h-10 text-indigo-400 mx-auto mb-2" />
                    <p className="text-sm text-gray-600">Upload CSV</p>
                  </div>
                </label>
              ) : (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4 flex items-center gap-3">
                  <CheckCircle className="w-6 h-6 text-green-600" />
                  <p className="text-sm font-medium flex-1">{file.name}</p>
                  <button onClick={() => {
                    if (platform === 'shopify') setShopifyFile(null);
                    else if (platform === 'tiktok') setTiktokFile(null);
                    else if (platform === 'subscription') setSubscriptionFile(null);
                    else if (platform === 'pl') setPlFile(null);
                  }}><X className="w-5 h-5 text-gray-400 hover:text-red-500" /></button>
                </div>
              )}
            </div>
          ))}
        </div>
        {status && (
          <div className={`rounded-lg p-4 mb-6 flex items-center gap-3 ${status.type === 'success' ? 'bg-green-50' : status.type === 'error' ? 'bg-red-50' : 'bg-blue-50'}`}>
            {status.type === 'success' && <CheckCircle className="w-5 h-5 text-green-600" />}
            {status.type === 'error' && <AlertCircle className="w-5 h-5 text-red-600" />}
            {status.type === 'info' && <RefreshCw className="w-5 h-5 text-blue-600 animate-spin" />}
            <p className="text-sm font-medium">{status.message}</p>
          </div>
        )}
        <button onClick={handleProcess} disabled={processing || (!shopifyFile && !tiktokFile && !subscriptionFile && !plFile)} className="w-full bg-indigo-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-indigo-700 disabled:bg-gray-300 mb-6">
          {processing ? 'Processing...' : 'Unify Orders'}
        </button>
        {showPLMapping && dashboardData?.plData && (
          <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl w-full max-w-4xl flex flex-col" style={{maxHeight: '85vh'}}>
              <div className="p-6 border-b">
                <h2 className="text-2xl font-bold mb-2">Classify P&L Line Items</h2>
              </div>
              <div className="flex-1 overflow-y-auto p-6">
                <div className="space-y-3">
                  {Object.entries(plMappings).map(([lineItem, category]) => (
                    <div key={lineItem} className="flex items-center gap-4 p-3 bg-gray-50 rounded-lg">
                      <div className="flex-1 font-medium text-sm">{lineItem}</div>
                      <select value={category} onChange={(e) => setPlMappings({...plMappings, [lineItem]: e.target.value})} className="px-3 py-2 border rounded-lg text-sm">
                        <option value="Shopify - Income">Shopify - Income</option>
                        <option value="Shopify - Discounts/Refunds">Shopify - Discounts/Refunds</option>
                        <option value="TikTok - Income">TikTok - Income</option>
                        <option value="TikTok - Discounts/Refunds">TikTok - Discounts/Refunds</option>
                        <option value="Other Income">Other Income</option>
                        <option value="Cost of Goods Sold">Cost of Goods Sold</option>
                        <option value="Merchant and Platform Fees">Merchant and Platform Fees</option>
                        <option value="Inward Shipping">Inward Shipping</option>
                        <option value="Outward Shipping">Outward Shipping</option>
                        <option value="Marketing Expenses">Marketing Expenses</option>
                        <option value="Operating Expenses">Operating Expenses</option>
                        <option value="Depreciation">Depreciation</option>
                        <option value="Interest">Interest</option>
                        <option value="Taxes">Taxes</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>
              <div className="p-6 border-t flex gap-3">
                <button onClick={() => { setShowPLMapping(false); setDashboardData({...dashboardData, plMappings}); }} className="flex-1 bg-indigo-600 text-white px-6 py-3 rounded-lg font-semibold">Save</button>
                <button onClick={() => setShowPLMapping(false)} className="px-6 py-3 border-2 rounded-lg font-semibold">Cancel</button>
              </div>
            </div>
          </div>
        )}
        {showDrillDown && drillDownData && (
          <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl w-full max-w-3xl" style={{maxHeight: '85vh', display: 'flex', flexDirection: 'column'}}>
              <div className="p-6 border-b">
                <h2 className="text-2xl font-bold">{drillDownData.category}</h2>
                <p className="text-gray-600">{drillDownData.month} - Total: {formatCurrency(drillDownData.total)}</p>
              </div>
              <div className="flex-1 overflow-y-auto p-6">
                {drillDownData.breakdown.map((item, idx) => (
                  <div key={idx} className="flex justify-between p-4 bg-gray-50 rounded-lg mb-2">
                    <div className="font-medium text-sm">{item.lineItem}</div>
                    <div className={item.amount < 0 ? 'text-red-600 font-semibold' : 'font-semibold'}>
                      {item.amount < 0 ? `(${formatCurrency(Math.abs(item.amount))})` : formatCurrency(item.amount)}
                    </div>
                  </div>
                ))}
              </div>
              <div className="p-6 border-t">
                <button onClick={() => setShowDrillDown(false)} className="w-full bg-indigo-600 text-white px-6 py-3 rounded-lg font-semibold">Close</button>
              </div>
            </div>
          </div>
        )}
        {downloadLinks && (
          <div className="bg-white rounded-xl p-6 mb-6">
            <a href={downloadLinks.csv} download="Master_Orders.csv" className="flex items-center justify-center gap-2 bg-indigo-600 text-white px-4 py-3 rounded-lg">
              <Download className="w-4 h-4" />Download CSV
            </a>
          </div>
        )}
        {dashboardData && (
          <div className="bg-white rounded-2xl shadow-xl p-6">
            <h2 className="text-2xl font-bold mb-6">Dashboard</h2>
            <div className="flex gap-2 mb-6 border-b overflow-x-auto">
              {['overview', 'products', 'merchandise', 'clv', 'cohorts', 'monthly', 'financials', 'charts'].map(tab => {
                if (tab === 'products' || tab === 'merchandise') {
                  if (!dashboardData.masterData || dashboardData.masterData.length === 0) return null;
                }
                if (tab === 'clv' || tab === 'cohorts' || tab === 'monthly') {
                  if (!dashboardData.subscriptionData || !dashboardData.subscriptionData.length) return null;
                }
                if (tab === 'financials' || tab === 'charts') {
                  if (!dashboardData.plData || !plMappings || Object.keys(plMappings).length === 0) return null;
                }
                return (
                  <button key={tab} onClick={() => setActiveTab(tab)} className={`px-4 py-2 font-medium whitespace-nowrap ${activeTab === tab ? 'text-indigo-600 border-b-2 border-indigo-600' : 'text-gray-600'}`}>
                    {tab === 'overview' ? 'Overview' : tab === 'products' ? 'Products' : tab === 'merchandise' ? 'Merchandise' : tab === 'clv' ? 'CLV' : tab === 'cohorts' ? 'Cohorts' : tab === 'monthly' ? 'Monthly Metrics' : tab === 'financials' ? 'Financials' : 'Charts'}
                  </button>
                );
              })}
            </div>

            {activeTab === 'overview' && dashboardData.kpis && (
              <div className="grid md:grid-cols-3 gap-6">
                <div className="bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl p-6 text-white">
                  <div className="text-sm opacity-90 mb-2">Total Revenue</div>
                  <div className="text-3xl font-bold">{formatCurrency(dashboardData.kpis.summary.totalRevenue)}</div>
                </div>
                <div className="bg-gradient-to-br from-green-500 to-teal-600 rounded-xl p-6 text-white">
                  <div className="text-sm opacity-90 mb-2">Total Orders</div>
                  <div className="text-3xl font-bold">{dashboardData.kpis.summary.totalOrders}</div>
                </div>
                <div className="bg-gradient-to-br from-orange-500 to-red-600 rounded-xl p-6 text-white">
                  <div className="text-sm opacity-90 mb-2">Total Units</div>
                  <div className="text-3xl font-bold">{dashboardData.kpis.summary.totalUnits}</div>
                </div>
              </div>
            )}

            {activeTab === 'products' && dashboardData.kpis && (
              <div>
                {!selectedProduct ? (
                  <div>
                    <h3 className="text-lg font-semibold mb-4">Top Products (Click for details)</h3>
                    {dashboardData.kpis.topProducts.slice(0, 10).map((product, idx) => (
                      <div key={idx} onClick={() => setSelectedProduct(product.product)} className="flex justify-between p-4 bg-gray-50 rounded-lg mb-2 cursor-pointer hover:bg-indigo-50">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center font-bold">{idx + 1}</div>
                          <div>
                            <div className="font-medium">{product.product}</div>
                            <div className="text-sm text-gray-500">{product.units} units</div>
                          </div>
                        </div>
                        <div className="font-bold">{formatCurrency(product.revenue)}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div>
                    <button onClick={() => setSelectedProduct(null)} className="mb-4 text-indigo-600">← Back</button>
                    <h3 className="text-xl font-semibold mb-4">{selectedProduct}</h3>
                    {(() => {
                      const breakdown = {};
                      dashboardData.masterData.filter(o => o.Product_Name === selectedProduct).forEach(o => {
                        if (!breakdown[o.Platform]) breakdown[o.Platform] = { revenue: 0, units: 0, orders: 0 };
                        breakdown[o.Platform].revenue += o.Total || 0;
                        breakdown[o.Platform].units += o.Quantity || 0;
                        breakdown[o.Platform].orders += 1;
                      });
                      return Object.entries(breakdown).map(([platform, data]) => (
                        <div key={platform} className="bg-white rounded-xl p-6 border-2 border-gray-200 mb-4">
                          <h4 className="text-lg font-semibold mb-3">{platform}</h4>
                          <div className="space-y-2">
                            <div className="flex justify-between">
                              <span>Revenue:</span>
                              <span className="font-bold">{formatCurrency(data.revenue)}</span>
                            </div>
                            <div className="flex justify-between">
                              <span>Units:</span>
                              <span>{data.units}</span>
                            </div>
                            <div className="flex justify-between">
                              <span>Orders:</span>
                              <span>{data.orders}</span>
                            </div>
                          </div>
                        </div>
                      ));
                    })()}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'merchandise' && dashboardData.masterData && (
              <div>
                <h3 className="text-xl font-semibold mb-6">Merchandise Metrics by Channel & Month</h3>
                {(() => {
                  const monthlyMetrics = {};
                  dashboardData.masterData.forEach(order => {
                    if (!order.Created_At || !order.Year || !order.Month) return;
                    const monthKey = `${order.Year}-${String(new Date(order.Created_At).getMonth() + 1).padStart(2, '0')}`;
                    const platform = order.Platform;
                    if (!monthlyMetrics[monthKey]) {
                      monthlyMetrics[monthKey] = {
                        month: `${order.Month} ${order.Year}`,
                        sortKey: monthKey,
                        Shopify: { gmv: 0, orders: 0, aov: 0 },
                        TikTok: { gmv: 0, orders: 0, aov: 0 },
                        Overall: { gmv: 0, orders: 0, aov: 0 }
                      };
                    }
                    const revenue = order.Total || 0;
                    monthlyMetrics[monthKey][platform].gmv += revenue;
                    monthlyMetrics[monthKey][platform].orders += 1;
                    monthlyMetrics[monthKey].Overall.gmv += revenue;
                    monthlyMetrics[monthKey].Overall.orders += 1;
                  });
                  Object.values(monthlyMetrics).forEach(metric => {
                    metric.Shopify.aov = metric.Shopify.orders > 0 ? metric.Shopify.gmv / metric.Shopify.orders : 0;
                    metric.TikTok.aov = metric.TikTok.orders > 0 ? metric.TikTok.gmv / metric.TikTok.orders : 0;
                    metric.Overall.aov = metric.Overall.orders > 0 ? metric.Overall.gmv / metric.Overall.orders : 0;
                  });
                  const sortedMetrics = Object.values(monthlyMetrics).sort((a, b) => b.sortKey.localeCompare(a.sortKey));
                  return (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse">
                        <thead>
                          <tr className="bg-gray-100">
                            <th className="px-4 py-3 text-left text-sm font-semibold border-r" rowSpan="2">Month</th>
                            <th className="px-4 py-3 text-center text-sm font-semibold border-r" colSpan="3">Shopify</th>
                            <th className="px-4 py-3 text-center text-sm font-semibold border-r" colSpan="3">TikTok</th>
                            <th className="px-4 py-3 text-center text-sm font-semibold" colSpan="3">Overall</th>
                          </tr>
                          <tr className="bg-gray-50">
                            <th className="px-4 py-2 text-center text-xs font-semibold">GMV</th>
                            <th className="px-4 py-2 text-center text-xs font-semibold">Orders</th>
                            <th className="px-4 py-2 text-center text-xs font-semibold border-r">AOV</th>
                            <th className="px-4 py-2 text-center text-xs font-semibold">GMV</th>
                            <th className="px-4 py-2 text-center text-xs font-semibold">Orders</th>
                            <th className="px-4 py-2 text-center text-xs font-semibold border-r">AOV</th>
                            <th className="px-4 py-2 text-center text-xs font-semibold">GMV</th>
                            <th className="px-4 py-2 text-center text-xs font-semibold">Orders</th>
                            <th className="px-4 py-2 text-center text-xs font-semibold">AOV</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {sortedMetrics.map((metric, idx) => (
                            <tr key={idx} className="hover:bg-gray-50">
                              <td className="px-4 py-3 text-sm font-medium border-r">{metric.month}</td>
                              <td className="px-4 py-3 text-sm text-right">{formatCurrency(metric.Shopify.gmv)}</td>
                              <td className="px-4 py-3 text-sm text-center">{metric.Shopify.orders}</td>
                              <td className="px-4 py-3 text-sm text-right border-r">{formatCurrency(metric.Shopify.aov)}</td>
                              <td className="px-4 py-3 text-sm text-right">{formatCurrency(metric.TikTok.gmv)}</td>
                              <td className="px-4 py-3 text-sm text-center">{metric.TikTok.orders}</td>
                              <td className="px-4 py-3 text-sm text-right border-r">{formatCurrency(metric.TikTok.aov)}</td>
                              <td className="px-4 py-3 text-sm text-right font-medium">{formatCurrency(metric.Overall.gmv)}</td>
                              <td className="px-4 py-3 text-sm text-center font-medium">{metric.Overall.orders}</td>
                              <td className="px-4 py-3 text-sm text-right font-medium">{formatCurrency(metric.Overall.aov)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </div>
            )}

            {activeTab === 'clv' && dashboardData.subscriptionData && (
              <div>
                <h3 className="text-xl font-semibold mb-6">Customer Lifetime Value (CLV) Analysis</h3>
                {(() => {
                  const totalRevenue = dashboardData.subscriptionData.reduce((sum, sub) => sum + (parseFloat(sub.total_subscription_revenue) || 0), 0);
                  const totalPayments = dashboardData.subscriptionData.reduce((sum, sub) => sum + (parseInt(sub.total_number_of_payments) || 0), 0);
                  const uniqueCustomers = dashboardData.subscriptionData.length;
                  const avgPurchaseValue = totalPayments > 0 ? totalRevenue / totalPayments : 0;
                  const purchaseFrequency = uniqueCustomers > 0 ? totalPayments / uniqueCustomers : 0;
                  let totalLifespanDays = 0;
                  let lifespanCount = 0;
                  dashboardData.subscriptionData.forEach(sub => {
                    const startDate = new Date(sub['order placed date']);
                    let endDate = new Date();
                    if (sub.cancelled_on && sub.cancelled_on !== '' && sub.cancelled_on !== 'null') {
                      endDate = new Date(sub.cancelled_on);
                    }
                    if (!isNaN(startDate.getTime()) && !isNaN(endDate.getTime())) {
                      const lifespan = Math.max(1, Math.floor((endDate - startDate) / (1000 * 60 * 60 * 24)));
                      totalLifespanDays += lifespan;
                      lifespanCount++;
                    }
                  });
                  const avgLifespanMonths = lifespanCount > 0 ? (totalLifespanDays / lifespanCount) / 30 : 0;
                  const clv = avgPurchaseValue * purchaseFrequency * avgLifespanMonths;
                  return (
                    <div>
                      <div className="bg-gradient-to-br from-indigo-50 to-purple-50 rounded-xl p-6 border border-indigo-200 mb-6">
                        <h4 className="text-lg font-semibold text-indigo-900 mb-3">How We Calculate CLV</h4>
                        <p className="text-gray-700 mb-3">Customer Lifetime Value (CLV) represents the total revenue you can expect from a customer throughout their relationship with your business.</p>
                        <div className="bg-white rounded-lg p-4">
                          <p className="font-mono text-sm text-indigo-600">CLV = (Average Purchase Value) × (Purchase Frequency) × (Average Customer Lifespan)</p>
                        </div>
                      </div>
                      <div className="grid md:grid-cols-4 gap-4">
                        <div className="bg-white rounded-lg p-4 border-2 border-indigo-300">
                          <div className="text-sm text-indigo-700 mb-1">Avg Purchase Value</div>
                          <div className="text-2xl font-bold text-indigo-900">{formatCurrency(avgPurchaseValue)}</div>
                        </div>
                        <div className="bg-white rounded-lg p-4 border-2 border-purple-300">
                          <div className="text-sm text-purple-700 mb-1">Purchase Frequency</div>
                          <div className="text-2xl font-bold text-purple-900">{purchaseFrequency.toFixed(2)}</div>
                        </div>
                        <div className="bg-white rounded-lg p-4 border-2 border-pink-300">
                          <div className="text-sm text-pink-700 mb-1">Avg Lifespan</div>
                          <div className="text-2xl font-bold text-pink-900">{avgLifespanMonths.toFixed(1)} mo</div>
                        </div>
                        <div className="bg-gradient-to-br from-indigo-500 to-purple-600 rounded-lg p-4 text-white">
                          <div className="text-sm opacity-90 mb-1">Customer Lifetime Value</div>
                          <div className="text-2xl font-bold">{formatCurrency(clv)}</div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {activeTab === 'cohorts' && dashboardData.cohortAnalysis && (
              <div>
                <h3 className="text-xl font-semibold mb-6">Cohort Analysis</h3>
                <table className="w-full">
                  <thead className="bg-gray-100">
                    <tr>
                      <th className="px-4 py-3 text-left text-sm font-semibold">Cohort</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold">Size</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold">Retention</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {dashboardData.cohortAnalysis.map((cohort, idx) => (
                      <tr key={idx} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm">{cohort.CohortMonth}</td>
                        <td className="px-4 py-3 text-sm">{cohort.CohortSize}</td>
                        <td className="px-4 py-3 text-sm">{cohort.Retention30}%</td>
                        <td className="px-4 py-3 text-sm">{formatCurrency(cohort.TotalRevenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {activeTab === 'monthly' && dashboardData.monthlyMetrics && (
              <div>
                <h3 className="text-xl font-semibold mb-6">Monthly Metrics</h3>
                <div className="grid md:grid-cols-3 gap-6 mb-6">
                  {(() => {
                    const activeSubscribers = dashboardData.subscriptionData.filter(sub => sub.status?.toLowerCase() === 'active');
                    const mrr = activeSubscribers.reduce((sum, sub) => sum + (parseFloat(sub['final price']) || 0), 0);
                    const arr = mrr * 12;
                    return (
                      <>
                        <div className="bg-gradient-to-br from-green-500 to-emerald-600 rounded-xl p-6 text-white">
                          <div className="text-sm opacity-90 mb-2">Current MRR</div>
                          <div className="text-3xl font-bold">{formatCurrency(mrr)}</div>
                        </div>
                        <div className="bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl p-6 text-white">
                          <div className="text-sm opacity-90 mb-2">ARR</div>
                          <div className="text-3xl font-bold">{formatCurrency(arr)}</div>
                        </div>
                        <div className="bg-gradient-to-br from-purple-500 to-pink-600 rounded-xl p-6 text-white">
                          <div className="text-sm opacity-90 mb-2">Active Subscribers</div>
                          <div className="text-3xl font-bold">{activeSubscribers.length}</div>
                        </div>
                      </>
                    );
                  })()}
                </div>
                <table className="w-full">
                  <thead className="bg-gray-100">
                    <tr>
                      <th className="px-4 py-3 text-left text-sm font-semibold">Month</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold">New Subs</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold">Cancelled</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold">Paused</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold">Active</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {dashboardData.monthlyMetrics.map((metric, idx) => (
                      <tr key={idx} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm font-medium">{metric.Month}</td>
                        <td className="px-4 py-3 text-sm">{metric.NewSubs}</td>
                        <td className="px-4 py-3 text-sm text-red-600">{metric.Cancelled}</td>
                        <td className="px-4 py-3 text-sm text-yellow-600">{metric.Paused}</td>
                        <td className="px-4 py-3 text-sm text-green-600 font-medium">{metric.Active}</td>
                        <td className="px-4 py-3 text-sm font-medium">{formatCurrency(metric.Revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {activeTab === 'financials' && dashboardData.plData && plMappings && (
              <div>
                <h3 className="text-xl font-semibold mb-6">Financial Performance</h3>
                {(() => {
                  const monthlyData = {};
                  const accountColumn = dashboardData.plData.accountColumn;
                  const months = Object.keys(dashboardData.plData[0] || {}).filter(k => k !== accountColumn && k !== 'Total');
                  months.forEach(month => {
                    const categories = {};
                    dashboardData.plData.forEach(row => {
                      const lineItem = row[accountColumn];
                      if (!lineItem) return;
                      const category = plMappings[lineItem] || 'Uncategorized';
                      const value = parseFloat(String(row[month] || '0').replace(/[^0-9.-]/g, '')) || 0;
                      categories[category] = (categories[category] || 0) + value;
                    });
                    monthlyData[month] = categories;
                  });
                  const formatMonthHeader = (m) => {
                    const map = { '_1': 'January', '_2': 'February', '_3': 'March', '_4': 'April', '_5': 'May', '_6': 'June', '_7': 'July', '_8': 'August', '_9': 'September', '_10': 'October', '_11': 'November', '_12': 'December' };
                    return map[m] ? `${map[m]} 2025` : m;
                  };
                  const formatVal = (v) => v < 0 ? <span className="text-red-600">({formatCurrency(Math.abs(v))})</span> : formatCurrency(v);
                  const renderAmount = (cat, m, val) => {
                    if (!val) return '-';
                    const display = val < 0 ? <span className="text-red-600">({formatCurrency(Math.abs(val))})</span> : formatCurrency(val);
                    return <span onClick={() => handleDrillDown(cat, m, val)} className="cursor-pointer hover:underline hover:text-indigo-600">{display}</span>;
                  };
                  const allCats = ['Shopify - Income', 'TikTok - Income', 'Other Income', 'Shopify - Discounts/Refunds', 'TikTok - Discounts/Refunds'];
                  return (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="bg-gray-100">
                            <th className="px-3 py-2 text-left font-semibold">Category</th>
                            {months.map(m => <th key={m} className="px-3 py-2 text-right font-semibold">{formatMonthHeader(m)}</th>)}
                            <th className="px-3 py-2 text-right font-semibold bg-indigo-100">YTD</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="bg-green-50 font-semibold"><td className="px-3 py-2">Income</td></tr>
                          {allCats.map(cat => (
                            <tr key={cat}><td className="px-3 py-2 pl-6">{cat}</td>
                            {months.map(m => <td key={m} className="px-3 py-2 text-right">{renderAmount(cat, m, monthlyData[m]?.[cat])}</td>)}
                            <td className="px-3 py-2 text-right bg-indigo-50 font-medium">{formatVal(months.reduce((s, m) => s + (monthlyData[m]?.[cat] || 0), 0))}</td>
                            </tr>
                          ))}
                          <tr className="bg-indigo-100 font-bold"><td className="px-3 py-2">Total for Income</td>
                          {months.map(m => <td key={m} className="px-3 py-2 text-right">{formatVal(allCats.reduce((s,c) => s + (monthlyData[m]?.[c] || 0), 0))}</td>)}
                          <td className="px-3 py-2 text-right bg-indigo-200 font-bold">{formatVal(months.reduce((s, m) => s + allCats.reduce((s2,c) => s2 + (monthlyData[m]?.[c] || 0), 0), 0))}</td>
                          </tr>
                          
                          <tr className="bg-orange-50 font-semibold"><td className="px-3 py-2">Cost of Goods Sold</td></tr>
                          <tr><td className="px-3 py-2 pl-6">Cost of Goods Sold</td>
                          {months.map(m => <td key={m} className="px-3 py-2 text-right">{renderAmount('Cost of Goods Sold', m, monthlyData[m]?.['Cost of Goods Sold'])}</td>)}
                          <td className="px-3 py-2 text-right bg-indigo-50 font-medium">{formatVal(months.reduce((s, m) => s + (monthlyData[m]?.['Cost of Goods Sold'] || 0), 0))}</td>
                          </tr>
                          
                          <tr className="bg-yellow-50 font-semibold"><td className="px-3 py-2">Shipping</td></tr>
                          <tr><td className="px-3 py-2 pl-6">Inward Shipping</td>
                          {months.map(m => <td key={m} className="px-3 py-2 text-right">{renderAmount('Inward Shipping', m, monthlyData[m]?.['Inward Shipping'])}</td>)}
                          <td className="px-3 py-2 text-right bg-indigo-50 font-medium">{formatVal(months.reduce((s, m) => s + (monthlyData[m]?.['Inward Shipping'] || 0), 0))}</td>
                          </tr>
                          <tr><td className="px-3 py-2 pl-6">Outward Shipping</td>
                          {months.map(m => <td key={m} className="px-3 py-2 text-right">{renderAmount('Outward Shipping', m, monthlyData[m]?.['Outward Shipping'])}</td>)}
                          <td className="px-3 py-2 text-right bg-indigo-50 font-medium">{formatVal(months.reduce((s, m) => s + (monthlyData[m]?.['Outward Shipping'] || 0), 0))}</td>
                          </tr>
                          <tr className="bg-indigo-100 font-bold"><td className="px-3 py-2">Total for Shipping</td>
                          {months.map(m => {
                            const tot = (monthlyData[m]?.['Inward Shipping'] || 0) + (monthlyData[m]?.['Outward Shipping'] || 0);
                            return <td key={m} className="px-3 py-2 text-right">{formatVal(tot)}</td>;
                          })}
                          <td className="px-3 py-2 text-right bg-indigo-200 font-bold">{formatVal(months.reduce((s, m) => s + (monthlyData[m]?.['Inward Shipping'] || 0) + (monthlyData[m]?.['Outward Shipping'] || 0), 0))}</td>
                          </tr>
                          
                          <tr className="bg-pink-50 font-semibold"><td className="px-3 py-2">Merchant Fees</td></tr>
                          <tr><td className="px-3 py-2 pl-6">Merchant and Platform Fees</td>
                          {months.map(m => <td key={m} className="px-3 py-2 text-right">{renderAmount('Merchant and Platform Fees', m, monthlyData[m]?.['Merchant and Platform Fees'])}</td>)}
                          <td className="px-3 py-2 text-right bg-indigo-50 font-medium">{formatVal(months.reduce((s, m) => s + (monthlyData[m]?.['Merchant and Platform Fees'] || 0), 0))}</td>
                          </tr>
                          <tr className="bg-indigo-100 font-bold"><td className="px-3 py-2">Total for Merchant Fees</td>
                          {months.map(m => <td key={m} className="px-3 py-2 text-right">{formatVal(monthlyData[m]?.['Merchant and Platform Fees'] || 0)}</td>)}
                          <td className="px-3 py-2 text-right bg-indigo-200 font-bold">{formatVal(months.reduce((s, m) => s + (monthlyData[m]?.['Merchant and Platform Fees'] || 0), 0))}</td>
                          </tr>
                          
                          <tr className="bg-blue-200 font-bold"><td className="px-3 py-2">Gross Profit</td>
                          {months.map(m => {
                            const income = allCats.reduce((s,c) => s + (monthlyData[m]?.[c] || 0), 0);
                            const fees = monthlyData[m]?.['Merchant and Platform Fees'] || 0;
                            const ship = (monthlyData[m]?.['Inward Shipping'] || 0) + (monthlyData[m]?.['Outward Shipping'] || 0);
                            return <td key={m} className="px-3 py-2 text-right">{formatVal(income - fees - ship)}</td>;
                          })}
                          <td className="px-3 py-2 text-right bg-blue-300 font-bold">{formatVal(months.reduce((s, m) => {
                            const income = allCats.reduce((s2,c) => s2 + (monthlyData[m]?.[c] || 0), 0);
                            const fees = monthlyData[m]?.['Merchant and Platform Fees'] || 0;
                            const ship = (monthlyData[m]?.['Inward Shipping'] || 0) + (monthlyData[m]?.['Outward Shipping'] || 0);
                            return s + (income - fees - ship);
                          }, 0))}</td>
                          </tr>
                          
                          <tr className="bg-purple-50 font-semibold"><td className="px-3 py-2">Expenses</td></tr>
                          {['Marketing Expenses', 'Operating Expenses', 'Depreciation'].map(cat => (
                            <tr key={cat}><td className="px-3 py-2 pl-6">{cat}</td>
                            {months.map(m => <td key={m} className="px-3 py-2 text-right">{renderAmount(cat, m, monthlyData[m]?.[cat])}</td>)}
                            <td className="px-3 py-2 text-right bg-indigo-50 font-medium">{formatVal(months.reduce((s, m) => s + (monthlyData[m]?.[cat] || 0), 0))}</td>
                            </tr>
                          ))}
                          <tr className="bg-indigo-100 font-bold"><td className="px-3 py-2">Total Expenses</td>
                          {months.map(m => {
                            const tot = (monthlyData[m]?.['Marketing Expenses'] || 0) + (monthlyData[m]?.['Operating Expenses'] || 0) + (monthlyData[m]?.['Depreciation'] || 0);
                            return <td key={m} className="px-3 py-2 text-right">{formatVal(tot)}</td>;
                          })}
                          <td className="px-3 py-2 text-right bg-indigo-200 font-bold">{formatVal(months.reduce((s, m) => s + (monthlyData[m]?.['Marketing Expenses'] || 0) + (monthlyData[m]?.['Operating Expenses'] || 0) + (monthlyData[m]?.['Depreciation'] || 0), 0))}</td>
                          </tr>
                          
                          <tr className="bg-green-200 font-bold"><td className="px-3 py-2">EBIT (Operating Profit)</td>
                          {months.map(m => {
                            const income = allCats.reduce((s,c) => s + (monthlyData[m]?.[c] || 0), 0);
                            const fees = monthlyData[m]?.['Merchant and Platform Fees'] || 0;
                            const ship = (monthlyData[m]?.['Inward Shipping'] || 0) + (monthlyData[m]?.['Outward Shipping'] || 0);
                            const grossProfit = income - fees - ship;
                            const exp = (monthlyData[m]?.['Marketing Expenses'] || 0) + (monthlyData[m]?.['Operating Expenses'] || 0) + (monthlyData[m]?.['Depreciation'] || 0);
                            return <td key={m} className="px-3 py-2 text-right">{formatVal(grossProfit - exp)}</td>;
                          })}
                          <td className="px-3 py-2 text-right bg-green-300 font-bold">{formatVal(months.reduce((s, m) => {
                            const income = allCats.reduce((s2,c) => s2 + (monthlyData[m]?.[c] || 0), 0);
                            const fees = monthlyData[m]?.['Merchant and Platform Fees'] || 0;
                            const ship = (monthlyData[m]?.['Inward Shipping'] || 0) + (monthlyData[m]?.['Outward Shipping'] || 0);
                            const grossProfit = income - fees - ship;
                            const exp = (monthlyData[m]?.['Marketing Expenses'] || 0) + (monthlyData[m]?.['Operating Expenses'] || 0) + (monthlyData[m]?.['Depreciation'] || 0);
                            return s + (grossProfit - exp);
                          }, 0))}</td>
                          </tr>
                          
                          <tr><td className="px-3 py-2">Interest</td>
                          {months.map(m => <td key={m} className="px-3 py-2 text-right">{renderAmount('Interest', m, monthlyData[m]?.['Interest'])}</td>)}
                          <td className="px-3 py-2 text-right bg-indigo-50 font-medium">{formatVal(months.reduce((s, m) => s + (monthlyData[m]?.['Interest'] || 0), 0))}</td>
                          </tr>
                          
                          <tr className="bg-yellow-200 font-bold"><td className="px-3 py-2">Income Before Taxes</td>
                          {months.map(m => {
                            const income = allCats.reduce((s,c) => s + (monthlyData[m]?.[c] || 0), 0);
                            const fees = monthlyData[m]?.['Merchant and Platform Fees'] || 0;
                            const ship = (monthlyData[m]?.['Inward Shipping'] || 0) + (monthlyData[m]?.['Outward Shipping'] || 0);
                            const grossProfit = income - fees - ship;
                            const exp = (monthlyData[m]?.['Marketing Expenses'] || 0) + (monthlyData[m]?.['Operating Expenses'] || 0) + (monthlyData[m]?.['Depreciation'] || 0);
                            const ebit = grossProfit - exp;
                            const int = monthlyData[m]?.['Interest'] || 0;
                            return <td key={m} className="px-3 py-2 text-right">{formatVal(ebit - int)}</td>;
                          })}
                          <td className="px-3 py-2 text-right bg-yellow-300 font-bold">{formatVal(months.reduce((s, m) => {
                            const income = allCats.reduce((s2,c) => s2 + (monthlyData[m]?.[c] || 0), 0);
                            const fees = monthlyData[m]?.['Merchant and Platform Fees'] || 0;
                            const ship = (monthlyData[m]?.['Inward Shipping'] || 0) + (monthlyData[m]?.['Outward Shipping'] || 0);
                            const grossProfit = income - fees - ship;
                            const exp = (monthlyData[m]?.['Marketing Expenses'] || 0) + (monthlyData[m]?.['Operating Expenses'] || 0) + (monthlyData[m]?.['Depreciation'] || 0);
                            const ebit = grossProfit - exp;
                            const int = monthlyData[m]?.['Interest'] || 0;
                            return s + (ebit - int);
                          }, 0))}</td>
                          </tr>
                          
                          <tr><td className="px-3 py-2">Taxes</td>
                          {months.map(m => <td key={m} className="px-3 py-2 text-right">{renderAmount('Taxes', m, monthlyData[m]?.['Taxes'])}</td>)}
                          <td className="px-3 py-2 text-right bg-indigo-50 font-medium">{formatVal(months.reduce((s, m) => s + (monthlyData[m]?.['Taxes'] || 0), 0))}</td>
                          </tr>
                          
                          <tr className="bg-indigo-600 text-white font-bold"><td className="px-3 py-2">Net Income</td>
                          {months.map(m => {
                            const income = allCats.reduce((s,c) => s + (monthlyData[m]?.[c] || 0), 0);
                            const fees = monthlyData[m]?.['Merchant and Platform Fees'] || 0;
                            const ship = (monthlyData[m]?.['Inward Shipping'] || 0) + (monthlyData[m]?.['Outward Shipping'] || 0);
                            const grossProfit = income - fees - ship;
                            const exp = (monthlyData[m]?.['Marketing Expenses'] || 0) + (monthlyData[m]?.['Operating Expenses'] || 0) + (monthlyData[m]?.['Depreciation'] || 0);
                            const ebit = grossProfit - exp;
                            const int = monthlyData[m]?.['Interest'] || 0;
                            const incomeBeforeTax = ebit - int;
                            const tax = monthlyData[m]?.['Taxes'] || 0;
                            const net = incomeBeforeTax - tax;
                            return <td key={m} className="px-3 py-2 text-right">{net < 0 ? `(${formatCurrency(Math.abs(net))})` : formatCurrency(net)}</td>;
                          })}
                          <td className="px-3 py-2 text-right bg-indigo-700 font-bold">{(() => {
                            const ytd = months.reduce((s, m) => {
                              const income = allCats.reduce((s2,c) => s2 + (monthlyData[m]?.[c] || 0), 0);
                              const fees = monthlyData[m]?.['Merchant and Platform Fees'] || 0;
                              const ship = (monthlyData[m]?.['Inward Shipping'] || 0) + (monthlyData[m]?.['Outward Shipping'] || 0);
                              const grossProfit = income - fees - ship;
                              const exp = (monthlyData[m]?.['Marketing Expenses'] || 0) + (monthlyData[m]?.['Operating Expenses'] || 0) + (monthlyData[m]?.['Depreciation'] || 0);
                              const ebit = grossProfit - exp;
                              const int = monthlyData[m]?.['Interest'] || 0;
                              const incomeBeforeTax = ebit - int;
                              const tax = monthlyData[m]?.['Taxes'] || 0;
                              return s + (incomeBeforeTax - tax);
                            }, 0);
                            return ytd < 0 ? `(${formatCurrency(Math.abs(ytd))})` : formatCurrency(ytd);
                          })()}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </div>
            )}

            {activeTab === 'charts' && dashboardData.plData && plMappings && (
              <div>
                <h3 className="text-xl font-semibold mb-6">Financial Charts</h3>
                {(() => {
                  const monthlyData = {};
                  const accountColumn = dashboardData.plData.accountColumn;
                  const months = Object.keys(dashboardData.plData[0] || {}).filter(k => k !== accountColumn && k !== 'Total');
                  months.forEach(month => {
                    const categories = {};
                    dashboardData.plData.forEach(row => {
                      const lineItem = row[accountColumn];
                      if (!lineItem) return;
                      const category = plMappings[lineItem] || 'Uncategorized';
                      const value = parseFloat(String(row[month] || '0').replace(/[^0-9.-]/g, '')) || 0;
                      categories[category] = (categories[category] || 0) + value;
                    });
                    monthlyData[month] = categories;
                  });
                  
                  const formatMonthHeader = (m) => {
                    const map = { '_1': 'Jan', '_2': 'Feb', '_3': 'Mar', '_4': 'Apr', '_5': 'May', '_6': 'Jun', '_7': 'Jul', '_8': 'Aug', '_9': 'Sep', '_10': 'Oct', '_11': 'Nov', '_12': 'Dec' };
                    return map[m] || m;
                  };
                  
                  const allCats = ['Shopify - Income', 'TikTok - Income', 'Other Income', 'Shopify - Discounts/Refunds', 'TikTok - Discounts/Refunds'];
                  const chartData = months.map(m => {
                    const income = allCats.reduce((s,c) => s + (monthlyData[m]?.[c] || 0), 0);
                    const fees = monthlyData[m]?.['Merchant and Platform Fees'] || 0;
                    const ship = (monthlyData[m]?.['Inward Shipping'] || 0) + (monthlyData[m]?.['Outward Shipping'] || 0);
                    const grossProfit = income - fees - ship;
                    const exp = (monthlyData[m]?.['Marketing Expenses'] || 0) + (monthlyData[m]?.['Operating Expenses'] || 0) + (monthlyData[m]?.['Depreciation'] || 0);
                    const ebit = grossProfit - exp;
                    const int = monthlyData[m]?.['Interest'] || 0;
                    const tax = monthlyData[m]?.['Taxes'] || 0;
                    const net = ebit - int - tax;
                    return {
                      month: formatMonthHeader(m),
                      income,
                      grossProfit,
                      ebit,
                      netIncome: net,
                      expenses: exp,
                      fees,
                      shipping: ship
                    };
                  });
                  
                  const maxValue = Math.max(...chartData.map(d => Math.max(d.income, d.grossProfit, d.ebit, Math.abs(d.netIncome))));
                  const minValue = Math.min(...chartData.map(d => Math.min(0, d.netIncome)));
                  const range = maxValue - minValue;
                  
                  return (
                    <div className="space-y-8">
                      <div className="bg-white rounded-xl border-2 border-gray-200 p-6">
                        <h4 className="text-lg font-semibold mb-4">Revenue & Profit Trend</h4>
                        <div className="relative h-80">
                          <svg className="w-full h-full">
                            <line x1="40" y1="20" x2="40" y2="280" stroke="#e5e7eb" strokeWidth="2"/>
                            <line x1="40" y1="280" x2="95%" y2="280" stroke="#e5e7eb" strokeWidth="2"/>
                            {[0, 25, 50, 75, 100].map(pct => (
                              <g key={pct}>
                                <line x1="35" y1={280 - (pct * 2.6)} x2="95%" y2={280 - (pct * 2.6)} stroke="#f3f4f6" strokeWidth="1"/>
                                <text x="5" y={285 - (pct * 2.6)} fontSize="10" fill="#6b7280">{formatCurrency(minValue + (range * pct / 100)).replace('.00', '')}</text>
                              </g>
                            ))}
                            {chartData.map((d, i) => {
                              const x = 60 + (i * (100 / chartData.length) * 8);
                              const yIncome = 280 - ((d.income - minValue) / range * 260);
                              const yGross = 280 - ((d.grossProfit - minValue) / range * 260);
                              const yEbit = 280 - ((d.ebit - minValue) / range * 260);
                              const yNet = 280 - ((d.netIncome - minValue) / range * 260);
                              return (
                                <g key={i}>
                                  <circle cx={x} cy={yIncome} r="4" fill="#6366f1"/>
                                  <circle cx={x} cy={yGross} r="4" fill="#10b981"/>
                                  <circle cx={x} cy={yEbit} r="4" fill="#f59e0b"/>
                                  <circle cx={x} cy={yNet} r="4" fill="#ef4444"/>
                                  {i < chartData.length - 1 && (
                                    <>
                                      <line x1={x} y1={yIncome} x2={60 + ((i+1) * (100 / chartData.length) * 8)} y2={280 - ((chartData[i+1].income - minValue) / range * 260)} stroke="#6366f1" strokeWidth="2"/>
                                      <line x1={x} y1={yGross} x2={60 + ((i+1) * (100 / chartData.length) * 8)} y2={280 - ((chartData[i+1].grossProfit - minValue) / range * 260)} stroke="#10b981" strokeWidth="2"/>
                                      <line x1={x} y1={yEbit} x2={60 + ((i+1) * (100 / chartData.length) * 8)} y2={280 - ((chartData[i+1].ebit - minValue) / range * 260)} stroke="#f59e0b" strokeWidth="2"/>
                                      <line x1={x} y1={yNet} x2={60 + ((i+1) * (100 / chartData.length) * 8)} y2={280 - ((chartData[i+1].netIncome - minValue) / range * 260)} stroke="#ef4444" strokeWidth="2"/>
                                    </>
                                  )}
                                  <text x={x} y="300" fontSize="12" textAnchor="middle" fill="#6b7280">{d.month}</text>
                                </g>
                              );
                            })}
                          </svg>
                        </div>
                        <div className="flex justify-center gap-6 mt-4">
                          <div className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded-full bg-indigo-500"></div>
                            <span className="text-sm">Income</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded-full bg-green-500"></div>
                            <span className="text-sm">Gross Profit</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded-full bg-amber-500"></div>
                            <span className="text-sm">EBIT</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded-full bg-red-500"></div>
                            <span className="text-sm">Net Income</span>
                          </div>
                        </div>
                      </div>

                      <div className="bg-white rounded-xl border-2 border-gray-200 p-6">
                        <h4 className="text-lg font-semibold mb-4">Expense Breakdown</h4>
                        <div className="relative h-80">
                          <svg className="w-full h-full">
                            <line x1="40" y1="20" x2="40" y2="280" stroke="#e5e7eb" strokeWidth="2"/>
                            <line x1="40" y1="280" x2="95%" y2="280" stroke="#e5e7eb" strokeWidth="2"/>
                            {chartData.map((d, i) => {
                              const x = 60 + (i * (100 / chartData.length) * 8);
                              const barWidth = 60;
                              const maxExp = Math.max(...chartData.map(d => Math.max(d.expenses, d.fees, d.shipping)));
                              const hExp = (d.expenses / maxExp) * 200;
                              const hFees = (d.fees / maxExp) * 200;
                              const hShip = (d.shipping / maxExp) * 200;
                              return (
                                <g key={i}>
                                  <rect x={x - 25} y={280 - hExp} width="15" height={hExp} fill="#8b5cf6"/>
                                  <rect x={x - 8} y={280 - hFees} width="15" height={hFees} fill="#ec4899"/>
                                  <rect x={x + 9} y={280 - hShip} width="15" height={hShip} fill="#06b6d4"/>
                                  <text x={x} y="300" fontSize="12" textAnchor="middle" fill="#6b7280">{d.month}</text>
                                </g>
                              );
                            })}
                          </svg>
                        </div>
                        <div className="flex justify-center gap-6 mt-4">
                          <div className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded bg-purple-500"></div>
                            <span className="text-sm">Operating Expenses</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded bg-pink-500"></div>
                            <span className="text-sm">Merchant Fees</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded bg-cyan-500"></div>
                            <span className="text-sm">Shipping</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}