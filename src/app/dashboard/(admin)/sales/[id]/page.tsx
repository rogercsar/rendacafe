'use client';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { ArrowLeft, Printer, Share2, Calendar, User, CreditCard, ShoppingBag, Truck, Loader2, FileText, Users, CheckCircle, X, DollarSign } from 'lucide-react';
import FiscalCoupon from '@/components/pos/FiscalCoupon';

export default function SaleDetailsPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
    const params = React.use(paramsPromise);
    const [sale, setSale] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [showReceipt, setShowReceipt] = useState(false);

    // Baixa na Nota State
    const [showBaixaModal, setShowBaixaModal] = useState(false);
    const [selectedPaymentForBaixa, setSelectedPaymentForBaixa] = useState<any>(null);
    const [baixaMethod, setBaixaMethod] = useState('pix');
    const [baixaDate, setBaixaDate] = useState(() => new Date().toISOString().split('T')[0]);
    const [baixaLoading, setBaixaLoading] = useState(false);


    useEffect(() => {
        const fetchSaleDetails = async () => {
            try {
                // Fetch Sale with Customer and Items
                const { data, error } = await supabase
                    .from('sales')
                    .select(`
                        *,
                        customers (name, email, phone),
                        seller:profiles!user_id (full_name),
                        sale_items (
                            quantity,
                            unit_price,
                            products (name, size, color, category)
                        )
                    `)
                    .eq('id', params.id)
                    .single();

                if (error) throw error;

                // Fetch Financial Transactions (Payments)
                const { data: paymentsData } = await supabase
                    .from('financial_transactions')
                    .select('*')
                    .eq('sale_id', params.id);

                // Fetch Delivery if exists
                const { data: deliveryData } = await supabase
                    .from('deliveries')
                    .select('*')
                    .eq('sale_id', params.id)
                    .maybeSingle();

                setSale({
                    ...data,
                    delivery: deliveryData,
                    payments: paymentsData || []
                });
            } catch (error) {
                console.error('Error fetching sale details:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchSaleDetails();
    }, [params.id]);

    const isPending = sale?.status === 'pending' || (sale?.payments && sale.payments.some((p: any) => p.status === 'pending'));
    const pendingAmount = sale?.payments && sale.payments.length > 0
        ? sale.payments.filter((p: any) => p.status === 'pending').reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0)
        : Number(sale?.total_amount || 0);

    const openBaixaModal = (payment?: any) => {
        setSelectedPaymentForBaixa(payment || null);
        setBaixaMethod('pix');
        setBaixaDate(new Date().toISOString().split('T')[0]);
        setShowBaixaModal(true);
    };

    const handleConfirmBaixa = async () => {
        setBaixaLoading(true);
        try {
            if (selectedPaymentForBaixa) {
                // Dar baixa em uma parcela específica
                const { error: txError } = await supabase
                    .from('financial_transactions')
                    .update({
                        status: 'paid',
                        date: baixaDate,
                        payment_method: `${selectedPaymentForBaixa.payment_method || 'nota'} (pago via ${baixaMethod})`
                    })
                    .eq('id', selectedPaymentForBaixa.id);

                if (txError) throw txError;

                const updatedPayments = sale.payments.map((p: any) =>
                    p.id === selectedPaymentForBaixa.id ? { ...p, status: 'paid', payment_method: `${p.payment_method || 'nota'} (pago via ${baixaMethod})` } : p
                );
                const remainingPending = updatedPayments.some((p: any) => p.status === 'pending');

                if (!remainingPending) {
                    await supabase.from('sales').update({ status: 'completed' }).eq('id', sale.id);
                }

                setSale((prev: any) => ({
                    ...prev,
                    status: remainingPending ? prev.status : 'completed',
                    payments: updatedPayments
                }));
                alert('Parcela baixada com sucesso!');
            } else {
                // Dar baixa em toda a venda / todas as parcelas
                const { error: txError } = await supabase
                    .from('financial_transactions')
                    .update({
                        status: 'paid',
                        date: baixaDate,
                        payment_method: `nota (pago via ${baixaMethod})`
                    })
                    .eq('sale_id', sale.id)
                    .eq('status', 'pending');

                if (txError) throw txError;

                const { error: saleError } = await supabase
                    .from('sales')
                    .update({ status: 'completed' })
                    .eq('id', sale.id);

                if (saleError) throw saleError;

                setSale((prev: any) => ({
                    ...prev,
                    status: 'completed',
                    payments: prev.payments ? prev.payments.map((p: any) => ({ ...p, status: 'paid' })) : []
                }));
                alert('Nota baixada com sucesso! Venda marcada como Concluída.');
            }
            setShowBaixaModal(false);
        } catch (err: any) {
            console.error('Erro ao dar baixa:', err);
            alert('Erro ao dar baixa na nota: ' + err.message);
        } finally {
            setBaixaLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[400px] gap-3">
                <Loader2 className="animate-spin text-neutral-400" size={40} />
                <p className="text-neutral-500 font-medium">Carregando detalhes da venda...</p>
            </div>
        );
    }

    if (!sale) {
        return (
            <div className="text-center py-20">
                <h2 className="text-xl font-bold text-neutral-900">Venda não encontrada</h2>
                <Link href="/dashboard/sales" className="text-blue-600 hover:underline mt-2 inline-block">
                    Voltar para lista de vendas
                </Link>
            </div>
        );
    }

    return (
        <div className="max-w-4xl mx-auto space-y-6">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 md:p-6 rounded-xl border border-neutral-200 shadow-sm">
                <div className="flex items-center gap-4">
                    <Link href="/dashboard/sales" className="p-2 bg-neutral-50 border border-neutral-200 rounded-lg text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 transition-colors">
                        <ArrowLeft size={20} />
                    </Link>
                    <div>
                        <div className="flex items-center gap-3">
                            <h1 className="text-xl md:text-2xl font-bold text-neutral-900 truncate max-w-[200px] md:max-w-md">Venda #{sale.id.slice(0, 8)}</h1>
                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                                sale.status === 'completed' 
                                ? 'bg-green-100 text-green-700 border-green-200' 
                                : 'bg-yellow-100 text-yellow-700 border-yellow-200'
                            }`}>
                                {sale.status === 'completed' ? 'Concluída' : 'Pendente (A Receber)'}
                            </span>
                        </div>
                        <div className="text-neutral-500 flex items-center gap-2 text-sm mt-1">
                            <Calendar size={14} className="text-neutral-400" /> {new Date(sale.created_at).toLocaleString('pt-BR')}
                        </div>
                    </div>
                </div>
                <div className="flex flex-wrap gap-2 w-full md:w-auto">
                    {isPending && (
                        <button 
                            onClick={() => openBaixaModal()}
                            className="flex-1 md:flex-none justify-center flex items-center gap-2 px-4 py-2.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 font-bold shadow-sm transition-all"
                        >
                            <CheckCircle size={18} /> <span>Dar Baixa na Nota</span>
                        </button>
                    )}
                    <button onClick={() => window.print()} className="flex-1 md:flex-none justify-center flex items-center gap-2 px-4 py-2.5 bg-white border border-neutral-200 rounded-lg hover:bg-neutral-50 text-neutral-700 font-medium shadow-sm transition-all">
                        <Printer size={18} /> <span className="hidden sm:inline">Imprimir</span>
                    </button>
                    <button 
                        onClick={() => setShowReceipt(true)}
                        className="flex-1 md:flex-none justify-center flex items-center gap-2 px-4 py-2.5 bg-neutral-900 text-white rounded-lg hover:bg-neutral-800 font-medium shadow-sm transition-all"
                    >
                        <FileText size={18} /> <span className="hidden sm:inline">Cupom Fiscal</span>
                    </button>
                    <button className="flex-1 md:flex-none justify-center flex items-center gap-2 px-4 py-2.5 bg-white border border-neutral-200 rounded-lg hover:bg-neutral-50 text-neutral-700 font-medium shadow-sm transition-all">
                        <Share2 size={18} /> <span className="hidden sm:inline">Compartilhar</span>
                    </button>
                </div>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
                {/* Main Content: Items */}
                <div className="md:col-span-2 space-y-6">
                    <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden shadow-sm">
                        <div className="p-4 bg-neutral-50 border-b border-neutral-200 font-bold text-neutral-900 flex items-center gap-2">
                            <ShoppingBag size={18} /> Itens do Pedido
                        </div>
                        <div className="divide-y divide-neutral-100">
                            {sale.sale_items?.map((item: any, idx: number) => (
                                <div key={idx} className="p-4 flex justify-between items-center group hover:bg-neutral-50">
                                    <div className="flex items-center gap-4">
                                        <div className="w-10 h-10 bg-neutral-100 rounded-md flex items-center justify-center text-neutral-400 font-bold">
                                            {item.quantity}x
                                        </div>
                                        <div>
                                            <p className="font-medium text-neutral-900 text-sm">{item.products?.name || 'Produto'}</p>
                                            <div className="flex flex-wrap gap-2 mt-0.5">
                                                {item.products?.category && <span className="text-[10px] bg-neutral-100 px-1.5 py-0.5 rounded text-neutral-500 uppercase font-bold">{item.products.category}</span>}
                                                {item.products?.size && <span className="text-[10px] bg-blue-50 px-1.5 py-0.5 rounded text-blue-600 uppercase font-bold">Tam: {item.products.size}</span>}
                                                {item.products?.color && <span className="text-[10px] bg-purple-50 px-1.5 py-0.5 rounded text-purple-600 uppercase font-bold">Cor: {item.products.color}</span>}
                                            </div>
                                            <p className="text-xs text-neutral-500 mt-1">Unit: R$ {Number(item.unit_price).toFixed(2)}</p>
                                        </div>
                                    </div>
                                    <p className="font-bold text-neutral-900">R$ {(item.quantity * item.unit_price).toFixed(2)}</p>
                                </div>
                            ))}
                        </div>
                        <div className="p-4 bg-neutral-50 border-t border-neutral-200 space-y-2">
                            <div className="flex justify-between text-sm text-neutral-600">
                                <span>Subtotal Produtos</span>
                                <span>R$ {Number(sale.total_amount + (sale.discount || 0) - (sale.delivery?.delivery_fee || 0)).toFixed(2)}</span>
                            </div>
                            {sale.discount > 0 && (
                                <div className="flex justify-between text-sm text-red-600 font-bold">
                                    <span>Desconto</span>
                                    <span>- R$ {Number(sale.discount).toFixed(2)}</span>
                                </div>
                            )}
                            {sale.delivery?.delivery_fee > 0 && (
                                <div className="flex justify-between text-sm text-neutral-600">
                                    <span>Taxa de Entrega</span>
                                    <span>R$ {Number(sale.delivery.delivery_fee).toFixed(2)}</span>
                                </div>
                            )}
                            {sale.delivery?.delivery_fee === 0 && (
                                <div className="flex justify-between text-sm text-neutral-600">
                                    <span>Taxa de Entrega</span>
                                    <span className="text-green-600 font-bold">Grátis</span>
                                </div>
                            )}
                            <div className="flex justify-between text-lg font-bold text-neutral-900 border-t border-neutral-200 pt-2 mt-2">
                                <span>Total Pago</span>
                                <span>R$ {Number(sale.total_amount).toFixed(2)}</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Sidebar: Info */}
                <div className="space-y-4">
                    {/* Customer */}
                    <div className="bg-white rounded-xl border border-neutral-200 p-5 shadow-sm hover:shadow-md transition-shadow">
                        <h3 className="text-xs font-bold text-neutral-500 uppercase tracking-wider mb-4 flex items-center gap-2 pb-3 border-b border-neutral-100">
                            <User size={16} className="text-neutral-400" /> Cliente
                        </h3>
                        {sale.customers ? (
                            <div className="space-y-1">
                                <p className="font-bold text-neutral-900">{sale.customers.name}</p>
                                <p className="text-sm text-neutral-500">{sale.customers.email || 'Sem email'}</p>
                                <p className="text-sm font-medium text-neutral-700 mt-2">{sale.customers.phone || 'Sem telefone'}</p>
                            </div>
                        ) : (
                            <p className="text-sm text-neutral-500">Consumidor Final</p>
                        )}
                    </div>

                    {/* Delivery */}
                    <div className="bg-white rounded-xl border border-neutral-200 p-5 shadow-sm hover:shadow-md transition-shadow">
                        <h3 className="text-xs font-bold text-neutral-500 uppercase tracking-wider mb-4 flex items-center gap-2 pb-3 border-b border-neutral-100">
                            <Truck size={16} className="text-neutral-400" /> Entrega
                        </h3>
                        <div className="space-y-1">
                            <p className="font-bold text-neutral-900">{sale.delivery ? 'Delivery' : 'Retirada na Loja'}</p>
                            {sale.delivery && (
                                <>
                                    <p className="text-sm text-neutral-600 mt-2">{sale.delivery.address}</p>
                                    <div className="flex items-center gap-2 mt-2">
                                        <div className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                            sale.delivery.status === 'delivered' ? 'bg-green-50 text-green-700 border-green-200' : 'bg-blue-50 text-blue-700 border-blue-200'
                                        }`}>
                                            {sale.delivery.status}
                                        </div>
                                        {sale.delivery.delivery_fee === 0 ? (
                                            <div className="inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase border bg-green-50 text-green-700 border-green-200">
                                                Taxa 0
                                            </div>
                                        ) : sale.delivery.delivery_fee > 0 ? (
                                            <div className="inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase border bg-neutral-50 text-neutral-700 border-neutral-200">
                                                Taxa: R$ {sale.delivery.delivery_fee.toFixed(2)}
                                            </div>
                                        ) : null}
                                    </div>
                                </>
                            )}
                        </div>
                    </div>

                    {/* Payment */}
                    <div className="bg-white rounded-xl border border-neutral-200 p-5 shadow-sm hover:shadow-md transition-shadow">
                        <h3 className="text-xs font-bold text-neutral-500 uppercase tracking-wider mb-4 flex items-center gap-2 pb-3 border-b border-neutral-100">
                            <CreditCard size={16} className="text-neutral-400" /> Pagamento
                        </h3>
                        
                        <div className="space-y-3">
                            {sale.payments && sale.payments.length > 0 ? (
                                sale.payments.map((p: any, i: number) => (
                                    <div key={i} className="flex justify-between items-center py-2.5 border-b border-neutral-100 last:border-0 gap-3">
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2">
                                                <p className="font-bold text-neutral-900 text-xs uppercase truncate">{p.payment_method || sale.payment_method}</p>
                                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                                    p.status === 'paid' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'
                                                }`}>
                                                    {p.status === 'paid' ? 'PAGO' : 'PENDENTE'}
                                                </span>
                                            </div>
                                            <p className="text-[10px] text-neutral-400 uppercase tracking-widest mt-0.5">
                                                Venc/Data: {new Date(p.date || sale.created_at).toLocaleDateString('pt-BR')}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <p className="font-black text-neutral-900 text-sm whitespace-nowrap">R$ {Number(p.amount).toFixed(2)}</p>
                                            {p.status === 'pending' && (
                                                <button
                                                    onClick={() => openBaixaModal(p)}
                                                    className="px-2 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded text-xs font-bold transition-colors flex items-center gap-1 shadow-sm"
                                                    title="Dar baixa nesta parcela"
                                                >
                                                    <CheckCircle size={12} /> Baixar
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <div className="space-y-3">
                                    <div className="flex justify-between items-center">
                                        <div>
                                            <p className="font-bold text-neutral-900 uppercase">{sale.payment_method}</p>
                                            {sale.installments > 1 && (
                                                <p className="text-xs text-neutral-500 mt-0.5">{sale.installments}x Parcelas</p>
                                            )}
                                        </div>
                                        <span className={`px-2.5 py-1 rounded-md text-xs font-bold border ${
                                            sale.status === 'completed' ? 'bg-green-100 text-green-700 border-green-200' : 'bg-yellow-100 text-yellow-700 border-yellow-200'
                                        }`}>
                                            {sale.status === 'completed' ? 'PAGO' : 'PENDENTE'}
                                        </span>
                                    </div>
                                    {sale.status === 'pending' && (
                                        <button
                                            onClick={() => openBaixaModal()}
                                            className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-2 shadow-sm"
                                        >
                                            <CheckCircle size={14} /> Dar Baixa na Nota
                                        </button>
                                    )}
                                </div>
                            )}

                            {sale.payments && sale.payments.length > 0 && isPending && (
                                <div className="pt-2 border-t border-neutral-100">
                                    <button
                                        onClick={() => openBaixaModal()}
                                        className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-2 shadow-sm"
                                    >
                                        <CheckCircle size={14} /> Dar Baixa em Todas as Parcelas
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Attendant */}
                    <div className="bg-white rounded-xl border border-neutral-200 p-5 shadow-sm hover:shadow-md transition-shadow">
                        <h3 className="text-xs font-bold text-neutral-500 uppercase tracking-wider mb-4 flex items-center gap-2 pb-3 border-b border-neutral-100">
                            <Users size={16} className="text-neutral-400" /> Atendente
                        </h3>
                        <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-neutral-100 flex items-center justify-center text-neutral-500 font-bold text-xs">
                                {sale.seller?.full_name?.charAt(0) || 'S'}
                            </div>
                            <div>
                                <p className="font-bold text-neutral-900 text-sm">{sale.seller?.full_name || 'Sistema / PDV'}</p>
                                <p className="text-[10px] text-neutral-400 uppercase tracking-widest font-bold">Responsável pela venda</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {sale && (
                <FiscalCoupon 
                    isOpen={showReceipt}
                    onClose={() => setShowReceipt(false)}
                    data={{
                        id: sale.id,
                        date: sale.created_at,
                        items: sale.sale_items?.map((item: any) => ({
                            name: item.products?.name || 'Produto',
                            quantity: item.quantity,
                            price: item.unit_price
                        })) || [],
                        total: sale.total_amount,
                        subtotal: sale.total_amount + (sale.discount || 0),
                        discount: sale.discount,
                        paymentMethod: sale.payment_method,
                        customerName: sale.customers?.name || 'Venda Balcão',
                        customerPhone: sale.customers?.phone || '',
                        sellerName: sale.seller?.full_name || 'Sistema'
                    }}
                />
            )}

            {/* Modal de Baixa na Nota */}
            {showBaixaModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in">
                    <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-neutral-200 space-y-5 animate-in zoom-in-95">
                        <div className="flex justify-between items-center border-b border-neutral-100 pb-3">
                            <div className="flex items-center gap-2 text-emerald-600">
                                <CheckCircle size={22} />
                                <h3 className="font-bold text-neutral-900 text-lg">Dar Baixa na Nota</h3>
                            </div>
                            <button
                                onClick={() => setShowBaixaModal(false)}
                                className="p-1 text-neutral-400 hover:text-neutral-600 rounded-lg hover:bg-neutral-100 transition-colors"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <div className="bg-neutral-50 p-3.5 rounded-xl border border-neutral-200 space-y-1.5 text-sm">
                            <div className="flex justify-between text-neutral-600">
                                <span>Venda:</span>
                                <span className="font-bold text-neutral-900">#{sale.id.slice(0, 8)}</span>
                            </div>
                            <div className="flex justify-between text-neutral-600">
                                <span>Cliente:</span>
                                <span className="font-bold text-neutral-900">{sale.customers?.name || 'Venda Balcão'}</span>
                            </div>
                            <div className="flex justify-between text-neutral-900 font-bold pt-1 border-t border-neutral-200 text-base">
                                <span>Valor a Baixar:</span>
                                <span className="text-emerald-600">
                                    R$ {selectedPaymentForBaixa ? Number(selectedPaymentForBaixa.amount).toFixed(2) : pendingAmount.toFixed(2)}
                                </span>
                            </div>
                            {selectedPaymentForBaixa && (
                                <p className="text-xs text-neutral-500 pt-1">
                                    Item: {selectedPaymentForBaixa.payment_method || 'Parcela'}
                                </p>
                            )}
                        </div>

                        <div className="space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-neutral-700 uppercase mb-1">
                                    Forma de Recebimento
                                </label>
                                <select
                                    value={baixaMethod}
                                    onChange={(e) => setBaixaMethod(e.target.value)}
                                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm text-neutral-900 font-medium bg-white focus:outline-none focus:ring-2 focus:ring-neutral-900"
                                >
                                    <option value="pix">Pix</option>
                                    <option value="dinheiro">Dinheiro</option>
                                    <option value="debito">Cartão de Débito</option>
                                    <option value="credito">Cartão de Crédito</option>
                                    <option value="transferencia">Transferência Bancária</option>
                                </select>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-neutral-700 uppercase mb-1">
                                    Data do Recebimento
                                </label>
                                <input
                                    type="date"
                                    value={baixaDate}
                                    onChange={(e) => setBaixaDate(e.target.value)}
                                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm text-neutral-900 font-medium bg-white focus:outline-none focus:ring-2 focus:ring-neutral-900"
                                />
                            </div>
                        </div>

                        <div className="flex gap-3 pt-2">
                            <button
                                onClick={() => setShowBaixaModal(false)}
                                className="flex-1 py-2.5 border border-neutral-300 rounded-lg text-sm font-bold text-neutral-700 hover:bg-neutral-50 transition-colors"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={handleConfirmBaixa}
                                disabled={baixaLoading}
                                className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-bold transition-colors shadow-sm disabled:opacity-50 flex items-center justify-center gap-1.5"
                            >
                                {baixaLoading ? (
                                    <>
                                        <Loader2 size={16} className="animate-spin" /> Baixando...
                                    </>
                                ) : (
                                    <>
                                        <CheckCircle size={16} /> Confirmar Baixa
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
