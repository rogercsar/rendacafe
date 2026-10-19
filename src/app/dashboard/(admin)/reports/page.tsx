'use client';
import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { 
    FileBarChart, Download, FileText, Calendar, Filter, ChevronRight, 
    PieChart, BarChart3, LineChart, Package, Users, DollarSign, Activity, 
    X, Loader2, Printer, TrendingUp, ShoppingBag, CreditCard, ArrowUpRight
} from 'lucide-react';
import { 
    BarChart as RechartsBarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, 
    ResponsiveContainer, PieChart as RechartsPieChart, Pie, Cell, AreaChart, Area 
} from 'recharts';
import Select from '@/components/ui/Select';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

type ReportCategory = 'Vendas' | 'Financeiro' | 'Estoque' | 'Clientes' | 'Operacional';

interface Report {
    id: number;
    title: string;
    description: string;
    type: 'PDF' | 'CSV' | 'XLS';
    category: ReportCategory;
}

const ALL_REPORTS: Report[] = [
    // Vendas
    { id: 1, category: 'Vendas', title: 'Vendas por Período', description: 'Detalhamento diário/mensal de vendas', type: 'PDF' },
    { id: 2, category: 'Vendas', title: 'Vendas por Categoria', description: 'Performance de vendas agrupada por categoria de produto', type: 'CSV' },
    { id: 3, category: 'Vendas', title: 'Vendas por Tamanho', description: 'Performance de vendas agrupada por tamanho da peça', type: 'XLS' },
    { id: 4, category: 'Vendas', title: 'Vendas por Clientes', description: 'Ranking de clientes com mais volume de compras', type: 'PDF' },
    { id: 5, category: 'Vendas', title: 'Ticket Médio por Cliente', description: 'Evolução do ticket médio associado aos clientes', type: 'XLS' },
    { id: 6, category: 'Vendas', title: 'Vendas por Produto', description: 'Ranking de produtos mais vendidos e curva ABC', type: 'CSV' },
    { id: 7, category: 'Vendas', title: 'Cancelamentos e Devoluções', description: 'Produtos devolvidos e motivos', type: 'CSV' },
    { id: 22, category: 'Vendas', title: 'Relatório de Trocas', description: 'Detalhamento de produtos trocados, créditos e diferença de valores', type: 'CSV' },
    { id: 23, category: 'Vendas', title: 'Comissões por Funcionária', description: 'Cálculo de comissão por vendedora excluindo a taxa de delivery/entrega', type: 'CSV' },

    // Financeiro
    { id: 8, category: 'Financeiro', title: 'Relatório por Máquina', description: 'Taxas e recebimentos agrupados por máquina (Infinity Pay, Pagseguro, etc)', type: 'XLS' },
    { id: 9, category: 'Financeiro', title: 'DRE Gerencial', description: 'Demonstrativo de Resultados do Exercício', type: 'PDF' },
    { id: 10, category: 'Financeiro', title: 'Fluxo de Caixa', description: 'Entradas e saídas previstas x realizadas', type: 'XLS' },
    { id: 11, category: 'Financeiro', title: 'Contas a Receber (Vendas em Nota)', description: 'Detalhamento de vendas a prazo/nota, clientes e status de recebimento', type: 'CSV' },

    // Clientes
    { id: 12, category: 'Clientes', title: 'Clientes por Categoria', description: 'Agrupamento de clientes por perfil/categoria', type: 'CSV' },
    { id: 13, category: 'Clientes', title: 'Clientes por Período', description: 'Aquisição de novos clientes ao longo do tempo', type: 'PDF' },
    { id: 14, category: 'Clientes', title: 'Clientes por Tamanho', description: 'Preferência de tamanhos (manequim) dos clientes', type: 'XLS' },
    { id: 15, category: 'Clientes', title: 'Clientes Inativos', description: 'Clientes sem compras há mais de 30/90 dias', type: 'XLS' },

    // Operacional / Eventos
    { id: 16, category: 'Operacional', title: 'Relatório de Loja Física', description: 'Indicadores exclusivos do ponto físico', type: 'PDF' },
    { id: 17, category: 'Operacional', title: 'Relatório de Malinhas', description: 'Performance das malinhas enviadas, taxas de conversão e retorno', type: 'CSV' },
    { id: 18, category: 'Operacional', title: 'Relatório de Orçamentos', description: 'Orçamentos gerados x convertidos em venda', type: 'XLS' },
    { id: 21, category: 'Operacional', title: 'Relatório por Entregador', description: 'Corridas, taxas pagas e entregas por motorista', type: 'XLS' },
    { id: 19, category: 'Estoque', title: 'Posição de Estoque Geral', description: 'Quantidade e valor atual do inventário', type: 'CSV' },
    { id: 20, category: 'Estoque', title: 'Produtos sem Giro', description: 'Itens parados há mais de 90 dias', type: 'XLS' },
];

const COLORS = ['#171717', '#25D366', '#3B82F6', '#F59E0B', '#8B5CF6', '#EC4899'];

export default function ReportsPage() {
    const [activeTab, setActiveTab] = useState<'visual' | 'export'>('visual');
    
    // Main Reports Directory State
    const [selectedCategory, setSelectedCategory] = useState<ReportCategory | 'Todos'>('Todos');
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedReport, setSelectedReport] = useState<Report | null>(null);
    const [isGenerating, setIsGenerating] = useState(false);
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [exportFormat, setExportFormat] = useState<'PDF' | 'CSV' | 'PRINT'>('PDF');
    
    const [selectedReportCategory, setSelectedReportCategory] = useState('Todas');
    const [reportCustomers, setReportCustomers] = useState<any[]>([]);
    const [reportCategories, setReportCategories] = useState<string[]>([]);
    const [selectedReportCustomer, setSelectedReportCustomer] = useState('Todos');
    const [reportMachines, setReportMachines] = useState<string[]>([]);
    const [reportSizes, setReportSizes] = useState<string[]>([]);
    const [selectedReportMachine, setSelectedReportMachine] = useState('Todas');
    const [selectedReportSize, setSelectedReportSize] = useState('Todos');
    const [reportEmployees, setReportEmployees] = useState<any[]>([]);
    const [selectedReportEmployee, setSelectedReportEmployee] = useState('Todos');
    const [companyName, setCompanyName] = useState('Renda Café');

    // Visual Dashboard State
    const [visualPeriodPreset, setVisualPeriodPreset] = useState<'month' | '30days' | 'year' | 'all'>('month');
    const [visualLoading, setVisualLoading] = useState(true);
    const [totalRevenue, setTotalRevenue] = useState(0);
    const [totalSalesCount, setTotalSalesCount] = useState(0);
    const [averageTicket, setAverageTicket] = useState(0);
    const [totalItemsSold, setTotalItemsSold] = useState(0);
    const [dailySalesChartData, setDailySalesChartData] = useState<any[]>([]);
    const [categoryChartData, setCategoryChartData] = useState<any[]>([]);
    const [paymentMethodData, setPaymentMethodData] = useState<any[]>([]);
    const [topProductsData, setTopProductsData] = useState<any[]>([]);

    // Load Filter Options & Initial Visual Data
    useEffect(() => {
        const fetchFilterData = async () => {
            const { data: custs } = await supabase.from('customers').select('id, name').order('name');
            if (custs) setReportCustomers(custs);

            const { data: prods } = await supabase.from('products').select('category, size');
            if (prods) {
                const cats = Array.from(new Set(prods.map((p: any) => p.category).filter(Boolean)));
                setReportCategories(cats as string[]);
                
                const sizes = Array.from(new Set(prods.map((p: any) => p.size).filter(Boolean)));
                setReportSizes(sizes as string[]);
            }

            const { data: trans } = await supabase.from('financial_transactions').select('description');
            if (trans) {
                const machines = Array.from(new Set(trans.map((t: any) => {
                    const match = t.description?.match(/\(([^)]+)\)$/);
                    if (match) {
                        const content = match[1];
                        const parts = content.split(' - ');
                        return parts.length > 1 ? parts[1] : content;
                    }
                    return null;
                }).filter(Boolean)));
                setReportMachines(machines as string[]);
            }

            const { data: emps } = await supabase.from('profiles').select('id, full_name').order('full_name');
            if (emps) {
                setReportEmployees(emps.filter((e: any) => e.full_name));
            }

            const { data: theme } = await supabase.from('company_themes').select('company_name').limit(1).maybeSingle();
            if (theme?.company_name) {
                setCompanyName(theme.company_name);
            }
        };
        fetchFilterData();
    }, []);

    // Load Visual Dashboard Metrics
    useEffect(() => {
        fetchVisualDashboard();
    }, [visualPeriodPreset, startDate, endDate]);

    const fetchVisualDashboard = async () => {
        setVisualLoading(true);
        try {
            let start = startDate;
            let end = endDate;

            if (!start || !end) {
                const now = new Date();
                if (visualPeriodPreset === 'month') {
                    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
                    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
                    start = firstDay.toISOString().split('T')[0];
                    end = lastDay.toISOString().split('T')[0];
                } else if (visualPeriodPreset === '30days') {
                    const past = new Date();
                    past.setDate(past.getDate() - 30);
                    start = past.toISOString().split('T')[0];
                    end = now.toISOString().split('T')[0];
                } else if (visualPeriodPreset === 'year') {
                    const firstDayYear = new Date(now.getFullYear(), 0, 1);
                    start = firstDayYear.toISOString().split('T')[0];
                    end = now.toISOString().split('T')[0];
                }
            }

            // Fetch Sales
            let query = supabase.from('sales').select('id, total_amount, created_at, payment_method, status').neq('status', 'cancelled');
            if (start) query = query.gte('created_at', start);
            if (end) query = query.lte('created_at', end + 'T23:59:59');

            const { data: salesData } = await query;
            const sales = salesData || [];

            // Calculate Totals
            const revenue = sales.reduce((sum: number, s: any) => sum + Number(s.total_amount || 0), 0);
            const count = sales.length;
            const avg = count > 0 ? revenue / count : 0;

            setTotalRevenue(revenue);
            setTotalSalesCount(count);
            setAverageTicket(avg);

            // Daily Sales Chart Data
            const daysMap: Record<string, number> = {};
            sales.forEach((s: any) => {
                const day = new Date(s.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
                daysMap[day] = (daysMap[day] || 0) + Number(s.total_amount || 0);
            });

            const chartArray = Object.keys(daysMap).map(d => ({
                day: d,
                valor: daysMap[d]
            })).slice(-15);
            setDailySalesChartData(chartArray);

            // Payment Methods Chart Data
            const payMap: Record<string, number> = {};
            sales.forEach((s: any) => {
                const method = s.payment_method || 'Outros';
                payMap[method] = (payMap[method] || 0) + Number(s.total_amount || 0);
            });
            const payArray = Object.keys(payMap).map(m => ({
                name: m,
                value: payMap[m]
            }));
            setPaymentMethodData(payArray);

            // Fetch Sale Items & Categories
            let itemsQuery = supabase.from('sale_items').select('quantity, unit_price, products(name, category, image_url)');
            const { data: itemsData } = await itemsQuery.limit(500);
            const items = itemsData || [];

            let itemsCount = 0;
            const catMap: Record<string, number> = {};
            const prodMap: Record<string, { name: string; quantity: number; revenue: number; image?: string }> = {};

            items.forEach((item: any) => {
                const qty = Number(item.quantity || 1);
                const price = Number(item.unit_price || 0);
                itemsCount += qty;

                const cat = item.products?.category || 'Geral';
                catMap[cat] = (catMap[cat] || 0) + (qty * price);

                const prodName = item.products?.name || 'Produto';
                if (!prodMap[prodName]) {
                    prodMap[prodName] = { name: prodName, quantity: 0, revenue: 0, image: item.products?.image_url };
                }
                prodMap[prodName].quantity += qty;
                prodMap[prodName].revenue += (qty * price);
            });

            setTotalItemsSold(itemsCount);

            // Category Array
            const catArray = Object.keys(catMap).map(c => ({
                category: c,
                total: catMap[c]
            })).sort((a, b) => b.total - a.total).slice(0, 6);
            setCategoryChartData(catArray);

            // Top Products Array
            const topProds = Object.values(prodMap).sort((a, b) => b.quantity - a.quantity).slice(0, 5);
            setTopProductsData(topProds);

        } catch (e) {
            console.error('Erro ao carregar dashboard visual:', e);
        } finally {
            setVisualLoading(false);
        }
    };

    const reportHasFilter = (reportId: number, filterType: 'customer' | 'category' | 'machine' | 'size' | 'employee') => {
        const customerReports = [4, 5, 11, 12, 13, 14, 15, 22];
        const categoryReports = [2, 6, 12, 22, 19, 20];
        const machineReports = [8];
        const sizeReports = [3, 14];
        const employeeReports = [1, 7, 11, 23];

        if (filterType === 'customer') return customerReports.includes(reportId);
        if (filterType === 'category') return categoryReports.includes(reportId);
        if (filterType === 'machine') return machineReports.includes(reportId);
        if (filterType === 'size') return sizeReports.includes(reportId);
        if (filterType === 'employee') return employeeReports.includes(reportId);
        return false;
    };

    const handleGenerate = async () => {
        setIsGenerating(true);
        try {
            let tableName = '';
            if (selectedReport?.category === 'Vendas') tableName = 'sales';
            if (selectedReport?.category === 'Financeiro') tableName = 'financial_transactions';
            if (selectedReport?.category === 'Estoque') tableName = 'products';
            if (selectedReport?.category === 'Clientes') tableName = 'customers';
            if (selectedReport?.category === 'Operacional') tableName = 'events_quotes';

            if (!tableName) throw new Error('Categoria não mapeada');

            let query;
            let dateColumn = 'created_at';

            if (selectedReport?.id === 11) {
                // Relatório de Contas a Receber: Vendas em Nota
                query = supabase.from('sales')
                    .select('id, created_at, total_amount, payment_method, installments, status, customer_id, user_id, customers(name, phone), profiles!sales_user_id_fkey(full_name)')
                    .ilike('payment_method', '%nota%')
                    .order('created_at', { ascending: false });
                dateColumn = 'created_at';
            } else if (selectedReport?.category === 'Vendas') {
                if (selectedReport.id === 22) {
                    query = supabase.from('sale_items')
                        .select('quantity, unit_price, sales(created_at, payment_method, customers(id, name), profiles!sales_user_id_fkey(full_name)), products(name, category, size, color)')
                        .lt('quantity', 0);
                    
                    if (selectedReportCustomer !== 'Todos') {
                        query = query.eq('sales.customer_id', selectedReportCustomer);
                    }
                    if (selectedReportCategory !== 'Todas') {
                        query = query.eq('products.category', selectedReportCategory);
                    }
                    dateColumn = 'sales.created_at';
                } else if (selectedReport.id === 23) {
                    query = supabase.from('sales').select('id, created_at, total_amount, delivery_fee, discount, status, payment_method, customers(name), profiles!sales_user_id_fkey(full_name, commission_percentage)').neq('status', 'cancelled').order('created_at', { ascending: false });
                    dateColumn = 'created_at';
                } else if (selectedReport.id === 7) {
                    query = supabase.from('sales').select('id, created_at, total_amount, payment_method, installments, status, customers(name, phone), profiles!sales_user_id_fkey(full_name)').eq('status', 'cancelled');
                } else if (selectedReport.id === 1 || selectedReport.id === 4 || selectedReport.id === 5) {
                    query = supabase.from('sales').select('id, created_at, total_amount, payment_method, installments, status, customers(name, phone), profiles!sales_user_id_fkey(full_name)');
                } else {
                    query = supabase.from('sale_items').select('quantity, unit_price, sales(created_at, payment_method, customers(name), profiles!sales_user_id_fkey(full_name)), products(name, category, size, color)');
                    dateColumn = 'sales.created_at';
                }
            } else if (selectedReport?.category === 'Financeiro') {
                query = supabase.from('financial_transactions').select('id, date, description, type, category, amount, status, payment_method, customer_name');
                dateColumn = 'date';
            } else if (selectedReport?.category === 'Estoque') {
                query = supabase.from('products').select('name, category, size, color, cost_price, sale_price, quantity, barcode');
            } else if (selectedReport?.category === 'Clientes') {
                query = supabase.from('customers').select('name, phone, email, document, address, created_at');
            } else if (selectedReport?.category === 'Operacional') {
                if (selectedReport.id === 21) {
                    query = supabase.from('deliveries').select('created_at, driver_name, driver_phone, driver_plate, address, delivery_fee, status, customers(name)');
                    dateColumn = 'created_at';
                } else {
                    query = supabase.from('events_quotes').select('type, title, status, customer_name, valid_until, total_amount, created_at');
                }
            } else {
                query = supabase.from(tableName).select('*');
            }
            
            if (startDate) query = query.gte(dateColumn, startDate);
            if (endDate) query = query.lte(dateColumn, endDate + 'T23:59:59');

            if (selectedReport) {
                if (reportHasFilter(selectedReport.id, 'employee') && selectedReportEmployee !== 'Todos') {
                    if (selectedReport.category === 'Vendas' || selectedReport.id === 11) {
                        query = query.eq(selectedReport.id === 22 ? 'sales.user_id' : 'user_id', selectedReportEmployee);
                    }
                }
                if (reportHasFilter(selectedReport.id, 'customer') && selectedReportCustomer !== 'Todos') {
                    if (selectedReport.category === 'Vendas' || selectedReport.id === 11) {
                        query = query.eq(selectedReport.id === 22 ? 'sales.customer_id' : 'customer_id', selectedReportCustomer);
                    } else if (selectedReport.category === 'Clientes') {
                        query = query.eq('id', selectedReportCustomer);
                    }
                }
                if (reportHasFilter(selectedReport.id, 'category') && selectedReportCategory !== 'Todas') {
                    query = query.eq(selectedReport.category === 'Vendas' || selectedReport.category === 'Estoque' ? 'products.category' : 'category', selectedReportCategory);
                }
                if (reportHasFilter(selectedReport.id, 'machine') && selectedReportMachine !== 'Todas') {
                    query = query.ilike('description', `%${selectedReportMachine}%`);
                }
                if (reportHasFilter(selectedReport.id, 'size') && selectedReportSize !== 'Todos') {
                    query = query.eq(selectedReport.category === 'Vendas' ? 'products.size' : 'size', selectedReportSize);
                }
            }

            const { data, error } = await query.limit(2000);
            if (error) throw error;

            if (!data || data.length === 0) {
                alert('Nenhum dado encontrado para gerar este relatório no período selecionado.');
                return;
            }

            let flattenedData: any[] = [];
            
            if (selectedReport?.id === 5) {
                const customerStats: Record<string, { totalSpent: number, saleCount: number }> = {};
                data.forEach((sale: any) => {
                    const customerName = sale.customers?.name || 'Cliente Balcão';
                    if (!customerStats[customerName]) {
                        customerStats[customerName] = { totalSpent: 0, saleCount: 0 };
                    }
                    customerStats[customerName].totalSpent += Number(sale.total_amount) || 0;
                    customerStats[customerName].saleCount += 1;
                });
                flattenedData = Object.keys(customerStats).map(name => {
                    const stats = customerStats[name];
                    return {
                        Cliente: name,
                        Total_Gasto: stats.totalSpent.toFixed(2),
                        Qtd_Compras: stats.saleCount,
                        Ticket_Medio: (stats.totalSpent / stats.saleCount).toFixed(2)
                    };
                }).sort((a, b) => Number(b.Total_Gasto) - Number(a.Total_Gasto));
            } else if (selectedReport?.id === 2) {
                const categoryStats: Record<string, { quantity: number, total: number }> = {};
                data.forEach((item: any) => {
                    const categoryName = item.products?.category || 'Sem Categoria';
                    if (!categoryStats[categoryName]) {
                        categoryStats[categoryName] = { quantity: 0, total: 0 };
                    }
                    categoryStats[categoryName].quantity += Number(item.quantity) || 0;
                    categoryStats[categoryName].total += (Number(item.quantity) || 0) * (Number(item.unit_price) || 0);
                });
                flattenedData = Object.keys(categoryStats).map(cat => ({
                    Categoria: cat,
                    Quantidade_Vendida: categoryStats[cat].quantity,
                    Faturamento_Total: categoryStats[cat].total.toFixed(2)
                })).sort((a, b) => Number(b.Faturamento_Total) - Number(a.Faturamento_Total));
            } else if (selectedReport?.id === 23) {
                const salesByEmployee: Record<string, any[]> = {};

                data.forEach((sale: any) => {
                    const empName = sale.profiles?.full_name || 'Vendedora Não Identificada';
                    if (!salesByEmployee[empName]) {
                        salesByEmployee[empName] = [];
                    }
                    salesByEmployee[empName].push(sale);
                });

                let grandTotalSales = 0;
                let grandTotalDelivery = 0;
                let grandTotalNetBase = 0;
                let grandTotalCommission = 0;
                let grandTotalSalesCount = 0;

                const rows: any[] = [];

                Object.keys(salesByEmployee).sort().forEach(empName => {
                    const empSales = salesByEmployee[empName];
                    let empTotalSales = 0;
                    let empTotalDelivery = 0;
                    let empTotalNetBase = 0;
                    let empTotalCommission = 0;
                    let empCommissionRate = 0;

                    empSales.forEach((sale: any) => {
                        const commissionRate = Number(sale.profiles?.commission_percentage || 0);
                        empCommissionRate = commissionRate;
                        const saleTotal = Number(sale.total_amount || 0);
                        const deliveryFee = Number(sale.delivery_fee || 0);
                        const netBase = Math.max(0, saleTotal - deliveryFee);
                        const commissionVal = netBase * (commissionRate / 100);

                        empTotalSales += saleTotal;
                        empTotalDelivery += deliveryFee;
                        empTotalNetBase += netBase;
                        empTotalCommission += commissionVal;

                        const dateFormatted = new Date(sale.created_at).toLocaleString('pt-BR', { 
                            day: '2-digit', 
                            month: '2-digit', 
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                        });

                        rows.push({
                            Data_Venda: dateFormatted,
                            ID_Venda: `#${sale.id.slice(0, 8)}`,
                            Funcionaria_Vendedora: empName,
                            Cliente: sale.customers?.name || 'Venda Balcão',
                            Forma_Pagamento: sale.payment_method || '-',
                            Valor_Bruto: saleTotal.toFixed(2),
                            Taxa_Delivery_Excluida: deliveryFee.toFixed(2),
                            Base_Calculo_Comissao: netBase.toFixed(2),
                            Percentual_Comissao: `${commissionRate}%`,
                            Valor_Comissao: commissionVal.toFixed(2)
                        });
                    });

                    // Subtotal da vendedora
                    rows.push({
                        Data_Venda: `--- SUBTOTAL ${empName.toUpperCase()} ---`,
                        ID_Venda: `${empSales.length} vendas`,
                        Funcionaria_Vendedora: empName,
                        Cliente: '---',
                        Forma_Pagamento: '---',
                        Valor_Bruto: empTotalSales.toFixed(2),
                        Taxa_Delivery_Excluida: empTotalDelivery.toFixed(2),
                        Base_Calculo_Comissao: empTotalNetBase.toFixed(2),
                        Percentual_Comissao: `${empCommissionRate}%`,
                        Valor_Comissao: empTotalCommission.toFixed(2)
                    });

                    grandTotalSales += empTotalSales;
                    grandTotalDelivery += empTotalDelivery;
                    grandTotalNetBase += empTotalNetBase;
                    grandTotalCommission += empTotalCommission;
                    grandTotalSalesCount += empSales.length;
                });

                // Total Geral no final
                rows.push({
                    Data_Venda: '=== TOTAL GERAL ===',
                    ID_Venda: `${grandTotalSalesCount} vendas`,
                    Funcionaria_Vendedora: `${Object.keys(salesByEmployee).length} funcionárias`,
                    Cliente: '---',
                    Forma_Pagamento: '---',
                    Valor_Bruto: grandTotalSales.toFixed(2),
                    Taxa_Delivery_Excluida: grandTotalDelivery.toFixed(2),
                    Base_Calculo_Comissao: grandTotalNetBase.toFixed(2),
                    Percentual_Comissao: '---',
                    Valor_Comissao: grandTotalCommission.toFixed(2)
                });

                flattenedData = rows;
            } else if (selectedReport?.id === 6) {
                const productStats: Record<string, { quantity: number, total: number, category: string }> = {};
                data.forEach((item: any) => {
                    const productName = item.products?.name || 'Produto Desconhecido';
                    if (!productStats[productName]) {
                        productStats[productName] = { quantity: 0, total: 0, category: item.products?.category || 'Sem Categoria' };
                    }
                    productStats[productName].quantity += Number(item.quantity) || 0;
                    productStats[productName].total += (Number(item.quantity) || 0) * (Number(item.unit_price) || 0);
                });
                flattenedData = Object.keys(productStats).map(prod => ({
                    Produto: prod,
                    Categoria: productStats[prod].category,
                    Quantidade_Vendida: productStats[prod].quantity,
                    Faturamento_Total: productStats[prod].total.toFixed(2)
                })).sort((a, b) => Number(b.Quantidade_Vendida) - Number(a.Quantidade_Vendida));
            } else if (selectedReport?.id === 11) {
                let grandTotalNota = 0;
                let pendingTotalNota = 0;
                let receivedTotalNota = 0;

                const rows = data.map((sale: any) => {
                    const saleTotal = Number(sale.total_amount || 0);
                    const isCompleted = sale.status === 'completed';
                    const isCancelled = sale.status === 'cancelled';

                    if (!isCancelled) {
                        grandTotalNota += saleTotal;
                        if (isCompleted) {
                            receivedTotalNota += saleTotal;
                        } else {
                            pendingTotalNota += saleTotal;
                        }
                    }

                    const dateFormatted = new Date(sale.created_at).toLocaleString('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                    });

                    return {
                        ID_Venda: `#${sale.id.slice(0, 8)}`,
                        Data_Venda: dateFormatted,
                        Cliente: sale.customers?.name || 'Cliente Balcão',
                        Telefone: sale.customers?.phone || '-',
                        Vendedora: sale.profiles?.full_name || 'Não informada',
                        Forma_Pagamento: sale.payment_method || 'Nota',
                        Parcelas: sale.installments ? `${sale.installments}x` : '1x',
                        Valor_Total: saleTotal.toFixed(2),
                        Status: isCompleted ? 'RECEBIDO (Baixado)' : isCancelled ? 'CANCELADA' : 'PENDENTE (A Receber)'
                    };
                });

                // Linha de resumo no final
                rows.push({
                    ID_Venda: '=== TOTAIS ===',
                    Data_Venda: `${data.length} vendas em nota`,
                    Cliente: `Pendentes: R$ ${pendingTotalNota.toFixed(2)}`,
                    Telefone: `Recebidos: R$ ${receivedTotalNota.toFixed(2)}`,
                    Vendedora: '---',
                    Forma_Pagamento: '---',
                    Parcelas: '---',
                    Valor_Total: grandTotalNota.toFixed(2),
                    Status: `Total Geral: R$ ${grandTotalNota.toFixed(2)}`
                });

                flattenedData = rows;
            } else {
                flattenedData = data.map((item: any) => {
                    const flatObj: any = {};
                    for (const [key, value] of Object.entries(item)) {
                        if (value && typeof value === 'object' && !Array.isArray(value)) {
                            for (const [nestedKey, nestedValue] of Object.entries(value)) {
                                const colName = `${key}_${nestedKey}`
                                    .replace('customers_name', 'Cliente')
                                    .replace('customers_phone', 'Telefone_Cliente')
                                    .replace('products_name', 'Produto')
                                    .replace('products_category', 'Categoria')
                                    .replace('products_size', 'Tamanho')
                                    .replace('products_color', 'Cor')
                                    .replace('sales_created_at', 'Data_Venda')
                                    .replace('sales_payment_method', 'Pagamento')
                                    .replace('sales_customers', 'Cliente_Obj')
                                    .replace('sales_profiles', 'Vendedor_Obj')
                                    .replace('profiles_full_name', 'Vendedor');
                                flatObj[colName] = nestedValue;
                            }
                        } else {
                            const colName = key
                                .replace('created_at', 'Data_Registro')
                                .replace('total_amount', 'Valor_Total')
                                .replace('payment_method', 'Metodo_Pagamento')
                                .replace('installments', 'Parcelas')
                                .replace('quantity', 'Quantidade')
                                .replace('unit_price', 'Preco_Unitario')
                                .replace('sale_price', 'Preco_Venda')
                                .replace('cost_price', 'Preco_Custo')
                                .replace('customer_name', 'Cliente')
                                .replace('driver_name', 'Entregador')
                                .replace('driver_phone', 'Telefone_Entregador')
                                .replace('driver_plate', 'Placa_Veiculo')
                                .replace('address', 'Endereco_Entrega')
                                .replace('delivery_fee', 'Taxa_Paga_Entregador')
                                .replace('status', 'Status')
                                .replace('amount', 'Valor')
                                .replace('description', 'Descricao')
                                .replace('date', 'Data');
                            flatObj[colName] = value;
                        }
                    }

                    if (flatObj['Cliente_Obj'] && typeof flatObj['Cliente_Obj'] === 'object') {
                        flatObj['Cliente'] = flatObj['Cliente_Obj'].name || 'Venda Balcão';
                        delete flatObj['Cliente_Obj'];
                    }
                    if (flatObj['Vendedor_Obj'] && typeof flatObj['Vendedor_Obj'] === 'object') {
                        flatObj['Vendedor'] = flatObj['Vendedor_Obj'].full_name || 'Não Informado';
                        delete flatObj['Vendedor_Obj'];
                    }

                    return flatObj;
                });
            }

            if (exportFormat === 'PDF') {
                const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
                
                // Company Name Header
                doc.setFontSize(16);
                doc.setFont('helvetica', 'bold');
                doc.setTextColor(23, 23, 23);
                doc.text(companyName.toUpperCase(), 40, 36);

                // Report Title
                doc.setFontSize(11);
                doc.setFont('helvetica', 'bold');
                doc.setTextColor(70, 70, 70);
                doc.text(selectedReport?.title || 'Relatório', 40, 52);

                // Subtitle
                doc.setFontSize(8.5);
                doc.setFont('helvetica', 'normal');
                doc.setTextColor(120);
                const dateStr = `Gerado em: ${new Date().toLocaleString('pt-BR')} | Período: ${startDate || 'Início'} até ${endDate || 'Hoje'}`;
                doc.text(dateStr, 40, 65);

                const headers = Object.keys(flattenedData[0]);
                const tableRows = flattenedData.map((row: any) => headers.map(h => String(row[h] ?? '')));

                autoTable(doc, {
                    head: [headers],
                    body: tableRows,
                    startY: 78,
                    styles: {
                        fontSize: 8,
                        cellPadding: 5,
                        font: 'helvetica'
                    },
                    headStyles: {
                        fillColor: [23, 23, 23],
                        textColor: [255, 255, 255],
                        fontStyle: 'bold'
                    },
                    alternateRowStyles: {
                        fillColor: [250, 250, 250]
                    },
                    didParseCell: (dataCell) => {
                        const rawRow = flattenedData[dataCell.row.index];
                        if (rawRow) {
                            const firstColVal = String(rawRow[headers[0]] || '');
                            if (firstColVal.includes('TOTAL GERAL')) {
                                dataCell.cell.styles.fillColor = [23, 23, 23];
                                dataCell.cell.styles.textColor = [255, 255, 255];
                                dataCell.cell.styles.fontStyle = 'bold';
                            } else if (firstColVal.includes('SUBTOTAL') || firstColVal.includes('TOTAL')) {
                                dataCell.cell.styles.fillColor = [240, 240, 240];
                                dataCell.cell.styles.textColor = [23, 23, 23];
                                dataCell.cell.styles.fontStyle = 'bold';
                            }
                        }
                    }
                });

                // Footer on all pages
                const totalPages = (doc as any).internal.getNumberOfPages();
                for (let i = 1; i <= totalPages; i++) {
                    doc.setPage(i);
                    doc.setFontSize(8);
                    doc.setTextColor(140);
                    doc.text(
                        `${companyName} - Sistema de Gestão Inteligente | Página ${i} de ${totalPages}`,
                        doc.internal.pageSize.width / 2,
                        doc.internal.pageSize.height - 18,
                        { align: 'center' }
                    );
                }

                const fileName = `relatorio_${selectedReport?.title.replace(/\s+/g, '_').toLowerCase()}.pdf`;
                doc.save(fileName);
            } else if (exportFormat === 'CSV') {
                const headers = Object.keys(flattenedData[0]).join(',');
                const rows = flattenedData.map((obj: any) => Object.values(obj).map(v => `"${String(v || '').replace(/"/g, '""')}"`).join(',')).join('\n');
                const csvHeader = `"${companyName.toUpperCase()} - RELATÓRIO DE ${selectedReport?.title.toUpperCase()}"\n"Gerado em: ${new Date().toLocaleString('pt-BR')} | Período: ${startDate || 'Início'} até ${endDate || 'Hoje'}"\n\n`;
                const csv = `${csvHeader}${headers}\n${rows}`;
                
                const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `relatorio_${selectedReport?.title.replace(/\s+/g, '_').toLowerCase()}.csv`;
                a.click();
                window.URL.revokeObjectURL(url);
            } else {
                const printWindow = window.open('', '_blank');
                if (printWindow) {
                    const headers = Object.keys(flattenedData[0]);
                    const html = `
                        <html>
                            <head>
                                <title>${companyName} - ${selectedReport?.title}</title>
                                <style>
                                    body { font-family: sans-serif; padding: 20px; color: #171717; }
                                    .company-name { font-size: 20px; font-weight: 900; text-transform: uppercase; margin-bottom: 2px; color: #171717; }
                                    h1 { color: #404040; margin-top: 0; margin-bottom: 4px; font-size: 14px; font-weight: bold; }
                                    p { color: #737373; font-size: 11px; margin-bottom: 20px; }
                                    table { width: 100%; border-collapse: collapse; font-size: 10px; }
                                    th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
                                    th { background-color: #f5f5f5; font-weight: bold; }
                                    .footer { margin-top: 25px; font-size: 9px; text-align: center; color: #a3a3a3; }
                                </style>
                            </head>
                            <body>
                                <div class="company-name">${companyName}</div>
                                <h1>${selectedReport?.title}</h1>
                                <p>Gerado em: ${new Date().toLocaleString('pt-BR')} | Período: ${startDate || 'Início'} até ${endDate || 'Hoje'}</p>
                                <table>
                                    <thead>
                                        <tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr>
                                    </thead>
                                    <tbody>
                                        ${flattenedData.map((row: any) => {
                                            const firstVal = String(row[headers[0]] || '');
                                            const isTotalRow = firstVal.includes('TOTAL') || firstVal.includes('SUBTOTAL');
                                            const isGrandTotal = firstVal.includes('TOTAL GERAL');
                                            const rowStyle = isGrandTotal 
                                                ? 'style="background-color: #171717; color: #ffffff; font-weight: bold;"' 
                                                : isTotalRow 
                                                ? 'style="background-color: #f5f5f5; font-weight: bold;"' 
                                                : '';
                                            return `<tr ${rowStyle}>${headers.map(h => `<td>${row[h]}</td>`).join('')}</tr>`;
                                        }).join('')}
                                    </tbody>
                                </table>
                                <div class="footer">Gerado por ${companyName} - Sistema de Gestão Inteligente</div>
                                <script>window.print();</script>
                            </body>
                        </html>
                    `;
                    printWindow.document.write(html);
                    printWindow.document.close();
                }
            }
            
            setSelectedReport(null);
        } catch (error: any) {
            console.error(error);
            alert('Erro ao gerar relatório: ' + error.message);
        } finally {
            setIsGenerating(false);
        }
    };

    const filteredReports = ALL_REPORTS.filter((r: Report) =>
        (selectedCategory === 'Todos' || r.category === selectedCategory) &&
        (r.title.toLowerCase().includes(searchTerm.toLowerCase()) || r.description.toLowerCase().includes(searchTerm.toLowerCase()))
    );

    const categories: { label: string; value: ReportCategory | 'Todos'; icon: any }[] = [
        { label: 'Todos', value: 'Todos', icon: FileBarChart },
        { label: 'Vendas', value: 'Vendas', icon: DollarSign },
        { label: 'Financeiro', value: 'Financeiro', icon: PieChart },
        { label: 'Estoque', value: 'Estoque', icon: Package },
        { label: 'Clientes', value: 'Clientes', icon: Users },
        { label: 'Operacional', value: 'Operacional', icon: Activity },
    ];

    return (
        <div className="space-y-6">
            {/* Header com Alternador entre Parte Visual e Impressão */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 md:p-6 rounded-2xl border border-neutral-200 shadow-xs">
                <div>
                    <h1 className="text-2xl font-bold text-neutral-900 flex items-center gap-2">
                        <FileBarChart className="text-neutral-900" size={26} /> Central de Relatórios & Indicadores
                    </h1>
                    <p className="text-xs text-neutral-500 mt-1">Acompanhe gráficos visuais em tempo real ou gere documentos para impressão e exportação.</p>
                </div>

                {/* Seletor das 2 Partes (Visual vs Impressão) */}
                <div className="flex bg-neutral-100 p-1 rounded-xl border border-neutral-200 shrink-0">
                    <button
                        onClick={() => setActiveTab('visual')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                            activeTab === 'visual'
                            ? 'bg-neutral-900 text-white shadow-sm'
                            : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200'
                        }`}
                    >
                        <BarChart3 size={16} /> Painel Visual & Gráficos
                    </button>
                    <button
                        onClick={() => setActiveTab('export')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                            activeTab === 'export'
                            ? 'bg-neutral-900 text-white shadow-sm'
                            : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200'
                        }`}
                    >
                        <Printer size={16} /> Relatórios para Impressão & Exportação
                    </button>
                </div>
            </div>

            {/* SEÇÃO 1: PAINEL VISUAL E GRÁFICOS */}
            {activeTab === 'visual' && (
                <div className="space-y-6 animate-in fade-in duration-200">
                    {/* Filtros de Data do Dashboard Visual */}
                    <div className="bg-white p-4 rounded-2xl border border-neutral-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                            <button
                                onClick={() => { setVisualPeriodPreset('month'); setStartDate(''); setEndDate(''); }}
                                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                                    visualPeriodPreset === 'month' && !startDate
                                    ? 'bg-neutral-900 text-white'
                                    : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                                }`}
                            >
                                Este Mês
                            </button>
                            <button
                                onClick={() => { setVisualPeriodPreset('30days'); setStartDate(''); setEndDate(''); }}
                                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                                    visualPeriodPreset === '30days' && !startDate
                                    ? 'bg-neutral-900 text-white'
                                    : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                                }`}
                            >
                                Últimos 30 Dias
                            </button>
                            <button
                                onClick={() => { setVisualPeriodPreset('year'); setStartDate(''); setEndDate(''); }}
                                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                                    visualPeriodPreset === 'year' && !startDate
                                    ? 'bg-neutral-900 text-white'
                                    : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                                }`}
                            >
                                Este Ano
                            </button>
                        </div>

                        <div className="flex items-center gap-2">
                            <input 
                                type="date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                className="px-3 py-1.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs text-neutral-800 outline-none focus:ring-2 focus:ring-[#25D366]"
                            />
                            <span className="text-xs text-neutral-400">até</span>
                            <input 
                                type="date"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                className="px-3 py-1.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs text-neutral-800 outline-none focus:ring-2 focus:ring-[#25D366]"
                            />
                        </div>
                    </div>

                    {/* KPI Metric Cards */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-xs space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-neutral-400 uppercase">Faturamento Total</span>
                                <div className="p-2 bg-green-100 text-green-700 rounded-xl">
                                    <DollarSign size={18} />
                                </div>
                            </div>
                            <h3 className="text-2xl font-black text-neutral-900">
                                {totalRevenue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                            </h3>
                            <p className="text-[10px] text-green-600 font-bold flex items-center gap-1">
                                <TrendingUp size={12} /> Total bruto de vendas
                            </p>
                        </div>

                        <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-xs space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-neutral-400 uppercase">Ticket Médio</span>
                                <div className="p-2 bg-blue-100 text-blue-700 rounded-xl">
                                    <Activity size={18} />
                                </div>
                            </div>
                            <h3 className="text-2xl font-black text-neutral-900">
                                {averageTicket.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                            </h3>
                            <p className="text-[10px] text-neutral-400 font-bold">Média por pedido</p>
                        </div>

                        <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-xs space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-neutral-400 uppercase">Total de Pedidos</span>
                                <div className="p-2 bg-purple-100 text-purple-700 rounded-xl">
                                    <ShoppingBag size={18} />
                                </div>
                            </div>
                            <h3 className="text-2xl font-black text-neutral-900">{totalSalesCount}</h3>
                            <p className="text-[10px] text-neutral-400 font-bold">Vendas concluídas</p>
                        </div>

                        <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-xs space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-neutral-400 uppercase">Peças Vendidas</span>
                                <div className="p-2 bg-amber-100 text-amber-700 rounded-xl">
                                    <Package size={18} />
                                </div>
                            </div>
                            <h3 className="text-2xl font-black text-neutral-900">{totalItemsSold}</h3>
                            <p className="text-[10px] text-neutral-400 font-bold">Unidades saídas do estoque</p>
                        </div>
                    </div>

                    {/* Charts Grid */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        {/* Daily Sales Bar Chart */}
                        <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-neutral-200 shadow-xs space-y-4">
                            <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                                <div>
                                    <h3 className="font-bold text-neutral-900 text-sm">Evolução do Faturamento Diário</h3>
                                    <p className="text-xs text-neutral-400">Total vendido em cada dia no período selecionado</p>
                                </div>
                                <BarChart3 size={20} className="text-neutral-400" />
                            </div>

                            <div className="h-64 w-full">
                                {visualLoading ? (
                                    <div className="flex items-center justify-center h-full text-neutral-400">
                                        <Loader2 className="animate-spin" size={32} />
                                    </div>
                                ) : (
                                    <ResponsiveContainer width="100%" height="100%">
                                        <RechartsBarChart data={dailySalesChartData}>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F3F4F6" />
                                            <XAxis dataKey="day" fontSize={11} tickLine={false} axisLine={false} stroke="#9CA3AF" />
                                            <YAxis fontSize={11} tickLine={false} axisLine={false} stroke="#9CA3AF" tickFormatter={(v) => `R$${v}`} />
                                            <Tooltip formatter={(val: any) => [`R$ ${Number(val).toFixed(2)}`, 'Vendas']} />
                                            <Bar dataKey="valor" fill="#171717" radius={[6, 6, 0, 0]} barSize={28} />
                                        </RechartsBarChart>
                                    </ResponsiveContainer>
                                )}
                            </div>
                        </div>

                        {/* Top Products Ranking */}
                        <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-xs space-y-4">
                            <div className="border-b border-neutral-100 pb-3">
                                <h3 className="font-bold text-neutral-900 text-sm">Top 5 Peças Mais Vendidas</h3>
                                <p className="text-xs text-neutral-400">Produtos com maior saída de estoque</p>
                            </div>

                            <div className="space-y-3">
                                {topProductsData.length === 0 ? (
                                    <p className="text-xs text-neutral-400 text-center py-8">Nenhum dado no período.</p>
                                ) : (
                                    topProductsData.map((prod, idx) => (
                                        <div key={idx} className="flex items-center justify-between p-2.5 bg-neutral-50 rounded-xl border border-neutral-100">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <span className="w-6 h-6 rounded-full bg-neutral-900 text-white font-black text-xs flex items-center justify-center shrink-0">
                                                    {idx + 1}
                                                </span>
                                                <div className="min-w-0">
                                                    <p className="font-bold text-xs text-neutral-900 truncate">{prod.name}</p>
                                                    <span className="text-[10px] text-neutral-400 font-semibold">{prod.quantity} un sold</span>
                                                </div>
                                            </div>
                                            <span className="font-extrabold text-xs text-neutral-900 shrink-0">
                                                {prod.revenue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                            </span>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Secondary Charts */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Vendas por Categoria */}
                        <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-xs space-y-4">
                            <div className="border-b border-neutral-100 pb-3">
                                <h3 className="font-bold text-neutral-900 text-sm">Faturamento por Categoria</h3>
                                <p className="text-xs text-neutral-400">Participação das categorias nas vendas</p>
                            </div>

                            <div className="space-y-3">
                                {categoryChartData.map((cat, idx) => {
                                    const percent = totalRevenue > 0 ? (cat.total / totalRevenue) * 100 : 0;
                                    return (
                                        <div key={idx} className="space-y-1">
                                            <div className="flex justify-between text-xs font-bold text-neutral-800">
                                                <span>{cat.category}</span>
                                                <span>{cat.total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} ({percent.toFixed(0)}%)</span>
                                            </div>
                                            <div className="w-full bg-neutral-100 rounded-full h-2 overflow-hidden">
                                                <div 
                                                    className="bg-neutral-900 h-full rounded-full transition-all"
                                                    style={{ width: `${percent}%` }}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Formas de Pagamento */}
                        <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-xs space-y-4">
                            <div className="border-b border-neutral-100 pb-3">
                                <h3 className="font-bold text-neutral-900 text-sm">Formas de Pagamento</h3>
                                <p className="text-xs text-neutral-400">Distribuição dos recebimentos</p>
                            </div>

                            <div className="space-y-3">
                                {paymentMethodData.map((pay, idx) => {
                                    const percent = totalRevenue > 0 ? (pay.value / totalRevenue) * 100 : 0;
                                    return (
                                        <div key={idx} className="flex items-center justify-between p-3 bg-neutral-50 rounded-xl border border-neutral-100">
                                            <div className="flex items-center gap-2">
                                                <CreditCard size={16} className="text-neutral-500" />
                                                <span className="text-xs font-bold text-neutral-900">{pay.name}</span>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-xs font-black text-neutral-900">
                                                    {pay.value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                                </p>
                                                <span className="text-[10px] text-neutral-400 font-bold">{percent.toFixed(1)}%</span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* SEÇÃO 2: RELATÓRIOS PARA IMPRESSÃO E EXPORTAÇÃO */}
            {activeTab === 'export' && (
                <div className="space-y-6 animate-in fade-in duration-200">
                    {/* Header de Filtros e Busca */}
                    <div className="bg-white p-4 rounded-2xl border border-neutral-200 shadow-xs space-y-4">
                        <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
                            {/* Filter category pills */}
                            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar w-full md:w-auto">
                                {categories.map(cat => {
                                    const Icon = cat.icon;
                                    const isSelected = selectedCategory === cat.value;

                                    return (
                                        <button
                                            key={cat.value}
                                            onClick={() => setSelectedCategory(cat.value)}
                                            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${
                                                isSelected 
                                                ? 'bg-neutral-900 text-white shadow-sm'
                                                : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                                            }`}
                                        >
                                            <Icon size={14} /> {cat.label}
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Search bar */}
                            <div className="relative w-full md:w-72">
                                <input
                                    type="text"
                                    placeholder="Buscar relatório..."
                                    className="w-full px-4 py-2 pl-9 bg-neutral-50 border border-neutral-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-[#25D366]"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                                <FileBarChart className="absolute left-3 top-2.5 text-neutral-400" size={16} />
                            </div>
                        </div>
                    </div>

                    {/* Reports Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {filteredReports.map((report: Report) => (
                            <div
                                key={report.id}
                                onClick={() => setSelectedReport(report)}
                                className="bg-white p-5 rounded-2xl border border-neutral-200 hover:border-neutral-400 hover:shadow-md transition-all group cursor-pointer flex flex-col justify-between"
                            >
                                <div>
                                    <div className="flex justify-between items-start mb-3">
                                        <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-neutral-100 text-neutral-600">
                                            {report.category}
                                        </span>
                                        <span className="text-[10px] font-bold text-neutral-500 border border-neutral-200 px-1.5 py-0.5 rounded">
                                            {report.type}
                                        </span>
                                    </div>
                                    <h3 className="font-bold text-neutral-900 mb-1 group-hover:text-[#25D366] transition-colors text-sm">
                                        {report.title}
                                    </h3>
                                    <p className="text-xs text-neutral-500 mb-4 line-clamp-2 leading-relaxed">
                                        {report.description}
                                    </p>
                                </div>

                                <div className="flex justify-end pt-3 border-t border-neutral-100">
                                    <button className="text-xs font-bold text-neutral-900 flex items-center gap-1 hover:underline">
                                        Configurar & Gerar <ChevronRight size={14} />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>

                    {filteredReports.length === 0 && (
                        <div className="text-center py-12 text-neutral-400 bg-white rounded-2xl border border-neutral-200">
                            <FileBarChart size={36} className="mx-auto mb-2 text-neutral-300" />
                            <p className="text-xs font-semibold">Nenhum relatório encontrado para sua busca.</p>
                        </div>
                    )}
                </div>
            )}

            {/* Modal de Configuração e Geração de Relatório para Impressão */}
            {selectedReport && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => !isGenerating && setSelectedReport(null)} />
                    <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
                        <div className="p-6">
                            <div className="flex justify-between items-start mb-6">
                                <div>
                                    <h3 className="text-lg font-bold text-neutral-900">{selectedReport.title}</h3>
                                    <p className="text-xs text-neutral-500 mt-0.5">{selectedReport.description}</p>
                                </div>
                                <button onClick={() => setSelectedReport(null)} className="p-1.5 hover:bg-neutral-100 rounded-full text-neutral-400">
                                    <X size={18} />
                                </button>
                            </div>

                            <div className="space-y-4 mb-6">
                                <div>
                                    <label className="block text-xs font-semibold text-neutral-700 mb-1">Data Inicial (Opcional)</label>
                                    <input 
                                        type="date" 
                                        value={startDate}
                                        onChange={(e) => setStartDate(e.target.value)}
                                        className="w-full p-2.5 border border-neutral-200 rounded-xl text-xs text-neutral-900 outline-none focus:ring-2 focus:ring-[#25D366]"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-neutral-700 mb-1">Data Final (Opcional)</label>
                                    <input 
                                        type="date" 
                                        value={endDate}
                                        onChange={(e) => setEndDate(e.target.value)}
                                        className="w-full p-2.5 border border-neutral-200 rounded-xl text-xs text-neutral-900 outline-none focus:ring-2 focus:ring-[#25D366]"
                                    />
                                </div>

                                {selectedReport && (
                                    <>
                                        {reportHasFilter(selectedReport.id, 'employee') && (
                                            <div>
                                                <label className="block text-xs font-semibold text-neutral-700 mb-1">Funcionária (Vendedora)</label>
                                                <Select
                                                    options={[{ id: 'Todos', name: 'Todas as Funcionárias' }, ...reportEmployees.map(e => ({ id: e.id, name: e.full_name }))]}
                                                    value={selectedReportEmployee}
                                                    valueType="id"
                                                    onChange={(val) => setSelectedReportEmployee(val as string)}
                                                    placeholder="Selecione a funcionária"
                                                />
                                            </div>
                                        )}
                                        {reportHasFilter(selectedReport.id, 'customer') && (
                                            <div>
                                                <label className="block text-xs font-semibold text-neutral-700 mb-1">Cliente</label>
                                                <Select
                                                    options={[{ id: 'Todos', name: 'Todos os Clientes' }, ...reportCustomers]}
                                                    value={selectedReportCustomer}
                                                    valueType="id"
                                                    onChange={(val) => setSelectedReportCustomer(val as string)}
                                                    placeholder="Selecione o cliente"
                                                />
                                            </div>
                                        )}
                                        {reportHasFilter(selectedReport.id, 'category') && (
                                            <div>
                                                <label className="block text-xs font-semibold text-neutral-700 mb-1">Categoria</label>
                                                <Select
                                                    options={[{ id: 'Todas', name: 'Todas as Categorias' }, ...reportCategories.map(c => ({ id: c, name: c }))]}
                                                    value={selectedReportCategory}
                                                    valueType="id"
                                                    onChange={(val) => setSelectedReportCategory(val as string)}
                                                    placeholder="Selecione a categoria"
                                                />
                                            </div>
                                        )}
                                        {reportHasFilter(selectedReport.id, 'machine') && (
                                            <div>
                                                <label className="block text-xs font-semibold text-neutral-700 mb-1">Máquina</label>
                                                <Select
                                                    options={[{ id: 'Todas', name: 'Todas as Máquinas' }, ...reportMachines.map(m => ({ id: m, name: m }))]}
                                                    value={selectedReportMachine}
                                                    valueType="id"
                                                    onChange={(val) => setSelectedReportMachine(val as string)}
                                                    placeholder="Selecione a máquina"
                                                />
                                            </div>
                                        )}
                                        {reportHasFilter(selectedReport.id, 'size') && (
                                            <div>
                                                <label className="block text-xs font-semibold text-neutral-700 mb-1">Tamanho</label>
                                                <Select
                                                    options={[{ id: 'Todos', name: 'Todos os Tamanhos' }, ...reportSizes.map(s => ({ id: s, name: s }))]}
                                                    value={selectedReportSize}
                                                    valueType="id"
                                                    onChange={(val) => setSelectedReportSize(val as string)}
                                                    placeholder="Selecione o tamanho"
                                                />
                                            </div>
                                        )}
                                    </>
                                )}
                                <div>
                                    <label className="block text-xs font-semibold text-neutral-700 mb-2">Formato / Modo de Exportação</label>
                                    <div className="grid grid-cols-3 gap-2">
                                        <button 
                                            type="button"
                                            onClick={() => setExportFormat('PDF')}
                                            className={`py-2.5 px-2 rounded-xl border text-xs font-bold flex flex-col items-center justify-center gap-1 transition-all ${exportFormat === 'PDF' ? 'bg-neutral-900 text-white border-neutral-900 shadow-md' : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'}`}
                                        >
                                            <FileText size={16} /> Documento (PDF)
                                        </button>
                                        <button 
                                            type="button"
                                            onClick={() => setExportFormat('CSV')}
                                            className={`py-2.5 px-2 rounded-xl border text-xs font-bold flex flex-col items-center justify-center gap-1 transition-all ${exportFormat === 'CSV' ? 'bg-neutral-900 text-white border-neutral-900 shadow-md' : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'}`}
                                        >
                                            <Download size={16} /> Planilha (CSV)
                                        </button>
                                        <button 
                                            type="button"
                                            onClick={() => setExportFormat('PRINT')}
                                            className={`py-2.5 px-2 rounded-xl border text-xs font-bold flex flex-col items-center justify-center gap-1 transition-all ${exportFormat === 'PRINT' ? 'bg-neutral-900 text-white border-neutral-900 shadow-md' : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'}`}
                                        >
                                            <Printer size={16} /> Impressão
                                        </button>
                                    </div>
                                    <p className="text-[10px] text-neutral-500 mt-2 px-1 font-medium">
                                        {exportFormat === 'PDF' && '⚡ Faz o download DIRETO do arquivo PDF na sua pasta de Downloads.'}
                                        {exportFormat === 'CSV' && '⚡ Faz o download DIRETO da planilha CSV na sua pasta de Downloads.'}
                                        {exportFormat === 'PRINT' && '🖨️ Abre a janela de impressão no navegador.'}
                                    </p>
                                </div>
                            </div>

                            <div className="flex gap-3 pt-2">
                                <button
                                    onClick={() => setSelectedReport(null)}
                                    className="flex-1 px-4 py-2.5 border border-neutral-200 text-neutral-700 rounded-xl font-bold text-xs hover:bg-neutral-50"
                                >
                                    Cancelar
                                </button>
                                <button
                                    onClick={handleGenerate}
                                    disabled={isGenerating}
                                    className="flex-1 px-4 py-2.5 bg-neutral-900 text-white rounded-xl font-bold text-xs hover:bg-black flex items-center justify-center gap-2 shadow-md disabled:opacity-50"
                                >
                                    {isGenerating ? <Loader2 size={16} className="animate-spin" /> : exportFormat === 'PRINT' ? <Printer size={16} /> : <Download size={16} />}
                                    {isGenerating ? 'Gerando...' : exportFormat === 'PDF' ? 'Baixar PDF Direto' : exportFormat === 'CSV' ? 'Baixar CSV Direto' : 'Imprimir no Navegador'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
