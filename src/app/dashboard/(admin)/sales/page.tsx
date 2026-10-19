'use client';
import { useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';
import Link from 'next/link';
import { Eye, Search, Filter, Loader2, Trash2, Receipt as ReceiptIcon, FileText, Tag, DollarSign, Activity } from 'lucide-react';
import Select from '@/components/ui/Select';
import FiscalCoupon from '@/components/pos/FiscalCoupon';
import { Pagination } from '@/components/ui/Pagination';

export default function SalesPage() {
    const [searchTerm, setSearchTerm] = useState('');
    const [originFilter, setOriginFilter] = useState('');
    const [paymentFilter, setPaymentFilter] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [dateFilter, setDateFilter] = useState('');
    const [sales, setSales] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedSale, setSelectedSale] = useState<any>(null);
    const [showReceipt, setShowReceipt] = useState(false);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalCount, setTotalCount] = useState(0);
    const itemsPerPage = 10;

    useEffect(() => {
        fetchSales();
    }, [currentPage, originFilter, paymentFilter, statusFilter, dateFilter]);

    const fetchSales = async () => {
        setLoading(true);
        try {
            const from = (currentPage - 1) * itemsPerPage;
            const to = from + itemsPerPage - 1;

            let query = supabase
                .from('sales')
                .select(`
                    *,
                    customers (name, email, phone),
                    seller:profiles!user_id (full_name),
                    sale_items (
                        product_id,
                        quantity,
                        unit_price,
                        products (name)
                    )
                `, { count: 'exact' });

            if (statusFilter) {
                query = query.eq('status', statusFilter);
            }

            if (paymentFilter) {
                query = query.ilike('payment_method', `%${paymentFilter}%`);
            }

            if (originFilter) {
                query = query.ilike('source', `%${originFilter}%`);
            }

            if (dateFilter) {
                query = query.gte('created_at', `${dateFilter}T00:00:00`).lte('created_at', `${dateFilter}T23:59:59`);
            }

            const { data, error, count } = await query
                .order('created_at', { ascending: false })
                .range(from, to);

            if (error) throw error;
            if (data) {
                setSales(data);
                setTotalCount(count || 0);
            }
        } catch (error) {
            console.error('Error fetching sales:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleCancelSale = async (sale: any) => {
        if (sale.status === 'cancelled') return;
        if (!confirm(`Deseja realmente CANCELAR a venda #${sale.id.slice(0,8)}? \n\nIsso irá:\n1. Devolver os itens ao estoque\n2. Estornar lançamentos financeiros\n3. Marcar a venda como cancelada.`)) return;

        try {
            setLoading(true);

            // 1. Restore Stock
            if (sale.sale_items && sale.sale_items.length > 0) {
                const stockUpdates = sale.sale_items.map(async (item: any) => {
                    // Fetch current stock to be safe
                    const { data: product } = await supabase
                        .from('products')
                        .select('quantity')
                        .eq('id', item.product_id)
                        .single();
                    
                    if (product) {
                        await supabase
                            .from('products')
                            .update({ quantity: product.quantity + item.quantity })
                            .eq('id', item.product_id);
                    }
                });
                await Promise.all(stockUpdates);
            }

            // 2. Delete Financial Transactions associated with this sale
            const { error: financeError } = await supabase
                .from('financial_transactions')
                .delete()
                .eq('sale_id', sale.id);

            if (financeError) {
                console.error('Error deleting financial transactions:', financeError);
                // We don't throw here to allow the rest of the cancellation to proceed, 
                // but we should know about it.
            }

            // 3. Update Sale Status
            const { error } = await supabase
                .from('sales')
                .update({ status: 'cancelled' })
                .eq('id', sale.id);

            if (error) throw error;
            
            // Update local state
            setSales(sales.map((s: any) => s.id === sale.id ? { ...s, status: 'cancelled' } : s));
            alert('Venda cancelada com sucesso. Estoque e financeiro atualizados.');
        } catch (error: any) {
            console.error('Error cancelling sale:', error);
            alert('Erro ao cancelar venda: ' + error.message);
        } finally {
            setLoading(false);
        }
    };

    const filteredSales = sales.filter((s: any) => {
        const customerName = s.customers?.name || 'Venda Balcão';
        return customerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
               s.id.toString().includes(searchTerm);
    });

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-neutral-900">Histórico de Vendas</h1>
                    <p className="text-neutral-500">Consulte todas as vendas realizadas.</p>
                </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-neutral-200 flex flex-col gap-4">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-3 text-neutral-400" size={20} />
                    <input
                        type="text"
                        placeholder="Buscar por cliente ou ID da venda..."
                        className="w-full pl-10 pr-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-neutral-900 text-neutral-900"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <Select
                        options={[
                            { id: '', name: 'Origem (Todas)' },
                            { id: 'Loja', name: 'Loja Física' },
                            { id: 'Evento', name: 'Eventos' },
                            { id: 'Orçamento', name: 'Orçamentos' },
                            { id: 'Malinha', name: 'Malinhas' }
                        ]}
                        value={originFilter}
                        valueType="id"
                        onChange={(val: string) => {
                            setOriginFilter(val);
                            setCurrentPage(1);
                        }}
                        placeholder="Origem"
                        icon={<Tag size={18} />}
                    />
                    <Select
                        options={[
                            { id: '', name: 'Pagamento (Todos)' },
                            { id: 'pix', name: 'Pix' },
                            { id: 'dinheiro', name: 'Dinheiro' },
                            { id: 'credito', name: 'Crédito' },
                            { id: 'debito', name: 'Débito' },
                            { id: 'nota', name: 'Nota (A Receber)' }
                        ]}
                        value={paymentFilter}
                        valueType="id"
                        onChange={(val: string) => {
                            setPaymentFilter(val);
                            setCurrentPage(1);
                        }}
                        placeholder="Pagamento"
                        icon={<DollarSign size={18} />}
                    />
                    <Select
                        options={[
                            { id: '', name: 'Status (Todos)' },
                            { id: 'completed', name: 'Concluída' },
                            { id: 'pending', name: 'Pendente (A Receber)' },
                            { id: 'cancelled', name: 'Cancelada' }
                        ]}
                        value={statusFilter}
                        valueType="id"
                        onChange={(val: string) => {
                            setStatusFilter(val);
                            setCurrentPage(1);
                        }}
                        placeholder="Status"
                        icon={<Activity size={18} />}
                    />
                    <div className="relative flex items-center">
                        <input
                            type="date"
                            value={dateFilter}
                            onChange={(e) => {
                                setDateFilter(e.target.value);
                                setCurrentPage(1);
                            }}
                            className="w-full px-3 py-2.5 border border-neutral-300 rounded-lg text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-900 bg-white"
                        />
                        {dateFilter && (
                            <button
                                onClick={() => {
                                    setDateFilter('');
                                    setCurrentPage(1);
                                }}
                                className="absolute right-2 text-xs text-neutral-400 hover:text-neutral-700 p-1"
                                title="Limpar data"
                            >
                                ✕
                            </button>
                        )}
                    </div>
                </div>

                {(searchTerm || originFilter || paymentFilter || statusFilter || dateFilter) && (
                    <div className="flex justify-between items-center text-xs text-neutral-500 pt-1 border-t border-neutral-100">
                        <span>Filtros ativos</span>
                        <button
                            onClick={() => {
                                setSearchTerm('');
                                setOriginFilter('');
                                setPaymentFilter('');
                                setStatusFilter('');
                                setDateFilter('');
                                setCurrentPage(1);
                            }}
                            className="text-neutral-900 hover:underline font-bold"
                        >
                            Limpar todos os filtros
                        </button>
                    </div>
                )}
            </div>

            <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden shadow-sm">
                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                    <table className="min-w-full divide-y divide-neutral-200">
                        <thead className="bg-neutral-50">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">ID</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">Data/Hora</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">Cliente / Origem</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">Pagamento</th>
                                <th className="px-6 py-3 text-center text-xs font-medium text-neutral-500 uppercase tracking-wider">Itens</th>
                                <th className="px-6 py-3 text-right text-xs font-medium text-neutral-500 uppercase tracking-wider">Total</th>
                                <th className="px-6 py-3 text-center text-xs font-medium text-neutral-500 uppercase tracking-wider">Status</th>
                                <th className="px-6 py-3 text-right text-xs font-medium text-neutral-500 uppercase tracking-wider">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-neutral-200">
                            {filteredSales.map((sale) => (
                                <tr key={sale.id} className="hover:bg-neutral-50 transition-colors">
                                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-neutral-900 truncate max-w-[100px]">#{sale.id.slice(0, 8)}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-500">{new Date(sale.created_at).toLocaleString('pt-BR')}</td>
                                    <td className="px-6 py-4 text-sm text-neutral-900">
                                        <div className="font-medium">{sale.customers?.name || 'Venda Balcão'}</div>
                                        {sale.source && <span className="text-[11px] text-neutral-400 font-medium">Origem: {sale.source}</span>}
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-500 uppercase">{sale.payment_method}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-500 text-center">-</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-900 font-bold text-right">R$ {sale.total_amount.toFixed(2)}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-center">
                                        <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${
                                            sale.status === 'completed' ? 'bg-green-100 text-green-800' : 
                                            sale.status === 'cancelled' ? 'bg-red-100 text-red-800' :
                                            'bg-yellow-100 text-yellow-800'
                                            }`}>
                                            {sale.status === 'completed' ? 'Concluída' : sale.status === 'cancelled' ? 'Cancelada' : 'Pendente'}
                                        </span>
                                    </td>

                                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                                        <div className="flex justify-end gap-2">
                                            <Link 
                                                href={`/dashboard/sales/${sale.id}`} 
                                                title="Ver Detalhes"
                                                className="p-2 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                                            >
                                                <Eye size={18} />
                                            </Link>
                                            <button 
                                                onClick={() => {
                                                    setSelectedSale(sale);
                                                    setShowReceipt(true);
                                                }}
                                                title="Ver Cupom"
                                                className="p-2 text-emerald-600 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors"
                                            >
                                                <ReceiptIcon size={18} />
                                            </button>
                                            <button
                                                onClick={() => handleCancelSale(sale)}
                                                disabled={sale.status === 'cancelled'}
                                                title="Cancelar Venda"
                                                className={`p-2 rounded-lg transition-colors ${sale.status === 'cancelled' ? 'text-neutral-300 bg-neutral-50 cursor-not-allowed' : 'text-red-600 bg-red-50 hover:bg-red-100'}`}
                                            >
                                                <Trash2 size={18} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Mobile Cards */}
                <div className="md:hidden grid grid-cols-1 divide-y divide-neutral-200">
                    {filteredSales.map((sale) => (
                        <div key={sale.id} className="p-4 space-y-3">
                            <div className="flex justify-between items-start">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <span className="font-bold text-neutral-900 text-xs">#{sale.id.slice(0, 8)}</span>
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${sale.status === 'completed' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'
                                            }`}>
                                            {sale.status === 'completed' ? 'Concluída' : 'Pendente'}
                                        </span>
                                    </div>
                                    <p className="text-sm font-bold text-neutral-900 mt-1">{sale.customers?.name || 'Venda Balcão'}</p>
                                    <p className="text-xs text-neutral-400 mt-1">{new Date(sale.created_at).toLocaleString('pt-BR')}</p>
                                </div>
                                <div className="text-right flex flex-col items-end gap-2">
                                    <p className="font-bold text-neutral-900">R$ {sale.total_amount.toFixed(2)}</p>
                                    <div className="flex gap-2">
                                        <Link 
                                            href={`/dashboard/sales/${sale.id}`} 
                                            className="p-2 bg-blue-50 text-blue-600 rounded-lg"
                                        >
                                            <Eye size={18} />
                                        </Link>
                                        <button 
                                            onClick={() => {
                                                setSelectedSale(sale);
                                                setShowReceipt(true);
                                            }}
                                            className="p-2 bg-emerald-50 text-emerald-600 rounded-lg"
                                        >
                                            <ReceiptIcon size={18} />
                                        </button>
                                        <button 
                                            onClick={() => handleCancelSale(sale)}
                                            disabled={sale.status === 'cancelled'}
                                            className={`p-2 rounded-lg ${sale.status === 'cancelled' ? 'text-neutral-300 bg-neutral-50' : 'text-red-600 bg-red-50'}`}
                                        >
                                            <Trash2 size={18} />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
                
                <Pagination 
                    currentPage={currentPage}
                    totalPages={Math.ceil(totalCount / itemsPerPage)}
                    onPageChange={setCurrentPage}
                    totalItems={totalCount}
                    itemsPerPage={itemsPerPage}
                />
            </div>

            {selectedSale && (
                <FiscalCoupon 
                    isOpen={showReceipt}
                    onClose={() => setShowReceipt(false)}
                    data={{
                        id: selectedSale.id,
                        date: selectedSale.created_at,
                        items: selectedSale.sale_items?.map((item: any) => ({
                            name: item.products?.name || 'Produto',
                            quantity: item.quantity,
                            price: item.unit_price
                        })) || [],
                        total: selectedSale.total_amount,
                        paymentMethod: selectedSale.payment_method,
                        customerName: selectedSale.customers?.name || 'Venda Balcão',
                        customerPhone: selectedSale.customers?.phone || '',
                        sellerName: selectedSale.profiles?.full_name || 'Sistema'
                    }}
                />
            )}
        </div>
    );
}
