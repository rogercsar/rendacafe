'use client';
import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { Search, ShoppingCart, Plus, Minus, Trash2, Truck, Calendar } from 'lucide-react';
import { useDelivery } from '@/components/providers/DeliveryProvider';
import { useFinance } from '@/components/providers/FinanceProvider';
import { useAuth } from '@/components/providers/AuthProvider';
import FiscalCoupon, { TransactionReceiptData } from '@/components/pos/FiscalCoupon';
import { DeliveryFormModal, DeliveryFormData } from '@/components/delivery/DeliveryFormModal';
import Select from '@/components/ui/Select';
import { Tag, User, CreditCard, Laptop, Layers } from 'lucide-react';

interface Product {
    id: string;
    name: string;
    sale_price: number;
    quantity: number;
    barcode: string;
    category?: string;
    color?: string;
    size?: string;
    categories?: { name: string };
    colors?: { name: string };
    sizes?: { name: string };
    image_url?: string;
}


interface CartItem extends Product {
    cart_id: string;
    quantity: number;
    isMimo?: boolean;
}

export default function POSPage() {
    const [products, setProducts] = useState<Product[]>([]);
    const [cart, setCart] = useState<CartItem[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [loading, setLoading] = useState(false);

    const [selectedCustomer, setSelectedCustomer] = useState('Venda Balcão');
    const [deliveryMethod, setDeliveryMethod] = useState('retirada');
    const [paymentMethod, setPaymentMethod] = useState('pix');
    const [selectedMachine, setSelectedMachine] = useState('');
    const [installments, setInstallments] = useState(1);
    const [discount, setDiscount] = useState(0);
    const [payments, setPayments] = useState<{ 
        method: string, 
        amount: number, 
        machine?: string,
        installments?: number,
        dueDates?: string[]
    }[]>([]);
    const [customPaymentAmount, setCustomPaymentAmount] = useState<string>('');
    const [splitMethod, setSplitMethod] = useState<string>('pix');
    const [splitMachine, setSplitMachine] = useState<string>('');

    // Helpers para datas de vencimento de notas
    const getDefaultDueDate = (daysAhead: number = 30) => {
        const d = new Date();
        d.setDate(d.getDate() + daysAhead);
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    const generateDueDates = (count: number) => {
        return Array.from({ length: count }, (_, i) => getDefaultDueDate(30 * (i + 1)));
    };

    const [notaInstallments, setNotaInstallments] = useState(1);
    const [notaDueDates, setNotaDueDates] = useState<string[]>([getDefaultDueDate(30)]);


    // Delivery State
    const [showDeliveryModal, setShowDeliveryModal] = useState(false);
    const [deliveryDetails, setDeliveryDetails] = useState<DeliveryFormData | null>(null);
    const [deliveryFee, setDeliveryFee] = useState(0);

    // Receipt State
    const [showReceipt, setShowReceipt] = useState(false);
    const [lastTransaction, setLastTransaction] = useState<TransactionReceiptData | null>(null);

    // Delivery & Finance Context
    const { addDelivery } = useDelivery();
    const { addTransaction } = useFinance();
    const { user } = useAuth();

    // Malinha Integration
    const [malinhaItems, setMalinhaItems] = useState<any[]>([]);
    const [saleSource, setSaleSource] = useState('loja'); // 'loja' or malinha item ID
    const [dbCustomers, setDbCustomers] = useState<any[]>([]);
    const [userProfile, setUserProfile] = useState<any>(null);
    const [operationMode, setOperationMode] = useState<'venda' | 'troca'>('venda');
    const [returnedItem, setReturnedItem] = useState<any>(null);
    const [dbMachines, setDbMachines] = useState<any[]>([]);
    const [customerHistory, setCustomerHistory] = useState<any[]>([]);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [exchangeSearchTerm, setExchangeSearchTerm] = useState('');
    const searchInputRef = { current: null as HTMLInputElement | null };

    // Helpers and State for Retroactive Sale Date
    const getLocalDateString = () => {
        const d = new Date();
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    const [saleDate, setSaleDate] = useState(getLocalDateString);

    useEffect(() => {
        const fetchData = async () => {
            try {
                // Fetch User Profile
                if (user?.id) {
                    const { data: profileData } = await supabase
                        .from('profiles')
                        .select('full_name')
                        .eq('id', user.id)
                        .single();
                    if (profileData) setUserProfile(profileData);
                }

                // Fetch Products (All products for exchange, filter for sale)
                const { data: productsData, error: productsError } = await supabase
                    .from('products')
                    .select('*, categories(name), colors(name), sizes(name)')
                    .order('name');
                
                if (productsError) throw productsError;
                if (productsData) setProducts(productsData);

                // Fetch Customers
                const { data: customersData } = await supabase
                    .from('customers')
                    .select('id, name, address, phone');
                
                if (customersData) setDbCustomers(customersData);

                // Fetch Malinha/Events (Required for Reference)
                const { data: malinhaData } = await supabase
                    .from('events_quotes')
                    .select('*')
                    .eq('status', 'active');
                
                if (malinhaData) setMalinhaItems(malinhaData);

                // Fetch Payment Machines
                const { data: machinesData } = await supabase
                    .from('payment_machines')
                    .select('*')
                    .eq('status', 'active');
                
                if (machinesData) setDbMachines(machinesData);

            } catch (error) {
                console.error('POS: Error fetching data:', error);
            }
        };
        fetchData();

        // 4. Realtime Subscription for Products (Stock Sync)
        const productsSubscription = supabase
            .channel('pos-stock-sync')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, (payload: any) => {
                console.log('POS: Stock Change Detected', payload);
                fetchData(); // Simplest way to keep everything synced, or we could update specifically the changed product
            })
            .subscribe();

        return () => {
            supabase.removeChannel(productsSubscription);
        };
    }, [user]);

    const addToCart = (product: Product) => {
        if (operationMode === 'troca' && !returnedItem) {
            setReturnedItem({ ...product, quantity: 1 });
            return;
        }
        setCart(prev => [
            ...prev,
            { ...product, quantity: 1, cart_id: Date.now().toString() + Math.random().toString(), isMimo: false }
        ]);
    };

    const updateQuantity = (cart_id: string, delta: number) => {
        setCart(prev => prev.map(item => {
            if (item.cart_id === cart_id) {
                const newQty = item.quantity + delta;
                return newQty > 0 ? { ...item, quantity: newQty } : item;
            }
            return item;
        }));
    };

    const removeFromCart = (cart_id: string) => {
        setCart(prev => prev.filter(item => item.cart_id !== cart_id));
    };

    const toggleMimo = (cart_id: string) => {
        setCart(prev => prev.map(item => item.cart_id === cart_id ? { ...item, isMimo: !item.isMimo } : item));
    };

    const itemsTotal = cart.reduce((acc: number, item: any) => acc + (item.isMimo ? 0 : item.sale_price * item.quantity), 0);
    const returnedTotal = returnedItem ? returnedItem.sale_price * (returnedItem.quantity || 1) : 0;

    const netDifference = itemsTotal - returnedTotal;
    const subtotal = operationMode === 'troca' ? netDifference : itemsTotal;
    const rawTotal = (operationMode === 'troca' ? netDifference : itemsTotal) + deliveryFee - discount;
    const total = Math.max(0, rawTotal);
    const customerCredit = rawTotal < 0 ? Math.abs(rawTotal) : 0;

    const getSearchableText = (p: Product) => {
        const getRelatedText = (field: any) => {
            if (!field) return '';
            if (Array.isArray(field)) return field.map(f => f.name || '').join(' ');
            return field.name || '';
        };

        return [
            p.name,
            p.barcode,
            p.category,
            getRelatedText(p.categories),
            p.color,
            getRelatedText(p.colors),
            p.size,
            getRelatedText(p.sizes)
        ].filter(Boolean).join(' ').toLowerCase();
    };

    const filteredProducts = products.filter(p => {
        // Only show items in stock for sale
        if (p.quantity <= 0) return false;

        if (!searchTerm) return true;
        const searchWords = searchTerm.toLowerCase().split(/\s+/).filter(w => w.length > 0);
        const searchableText = getSearchableText(p);
        return searchWords.every(word => searchableText.includes(word));
    });

    const handleDeliveryMethodChange = (method: string) => {
        setDeliveryMethod(method);
        if (method === 'delivery') {
            const cartSummary = cart.map(i => `${i.quantity}x ${i.name}`).join(', ');
            const customerObj = dbCustomers.find(c => c.name === selectedCustomer);
            
            setDeliveryDetails(prev => ({
                customer: selectedCustomer !== 'Venda Balcão' ? selectedCustomer : (prev?.customer || ''),
                address: customerObj?.address || prev?.address || '',
                items: cartSummary,
                driverName: prev?.driverName || '',
                driverPhone: prev?.driverPhone || '',
                driverPlate: prev?.driverPlate || '',
                deliveryFee: prev?.deliveryFee || 0,
            }));
            setShowDeliveryModal(true);
        } else {
            setDeliveryDetails(null);
            setDeliveryFee(0);
        }
    };

    // Auto-update delivery details when customer changes
    useEffect(() => {
        if (selectedCustomer !== 'Venda Balcão') {
            const customerObj = dbCustomers.find(c => c.name === selectedCustomer);
            
            console.log('POS: Customer Changed', { 
                name: selectedCustomer, 
                address: customerObj?.address 
            });

            if (customerObj?.address) {
                setDeliveryDetails(prev => {
                    // Only update if current address is empty or we are specifically in delivery mode
                    if (!prev?.address || prev.address === '') {
                        return {
                            ...prev,
                            customer: selectedCustomer,
                            address: customerObj.address,
                            items: prev?.items || cart.map(i => `${i.quantity}x ${i.name}`).join(', '),
                            driverName: prev?.driverName || '',
                            driverPhone: prev?.driverPhone || '',
                            driverPlate: prev?.driverPlate || '',
                            deliveryFee: prev?.deliveryFee || 0,
                        };
                    }
                    return prev;
                });
            }
        }
    }, [selectedCustomer, dbCustomers]);




    // Fetch Customer History when mode is 'troca' or customer changes
    useEffect(() => {
        const fetchHistory = async () => {
            if (operationMode !== 'troca' || selectedCustomer === 'Venda Balcão') {
                setCustomerHistory([]);
                return;
            }

            setHistoryLoading(true);
            try {
                const customerId = dbCustomers.find(c => c.name === selectedCustomer)?.id;
                if (!customerId) return;

                const { data, error } = await supabase
                    .from('sales')
                    .select(`
                        id, 
                        created_at, 
                        sale_items (
                            id, 
                            quantity, 
                            unit_price, 
                            products (id, name, barcode, image_url, color, size)
                        )
                    `)
                    .eq('customer_id', customerId)
                    .order('created_at', { ascending: false })
                    .limit(5);

                if (error) throw error;
                
                // Flatten items
                const historyItems = data?.flatMap((sale: any) => 
                    sale.sale_items.map((item: any) => ({
                        ...item.products,
                        sale_price: item.unit_price,
                        sale_id: sale.id,
                        sale_date: sale.created_at
                    }))
                ) || [];

                setCustomerHistory(historyItems);
            } catch (error) {
                console.error('POS: Error fetching history:', error);
            } finally {
                setHistoryLoading(false);
            }
        };

        fetchHistory();
    }, [operationMode, selectedCustomer, dbCustomers]);

    const handleDeliverySubmit = (data: DeliveryFormData, addToTotal: boolean) => {
        setDeliveryDetails(data);
        if (addToTotal) {
            setDeliveryFee(data.deliveryFee);
        } else {
            setDeliveryFee(0);
        }
        setShowDeliveryModal(false);
        setDeliveryMethod('delivery');
    };

    const confirmPayment = async () => {
        setLoading(true);
        try {
            // 1. Save Sale to Supabase
            const customerId = dbCustomers.find(c => c.name === selectedCustomer)?.id;
            
            const effectiveInstallments = payments.length > 0 
                ? (payments.find(p => p.method === 'nota')?.installments || payments.find(p => p.method === 'credito')?.installments || installments)
                : (splitMethod === 'nota' ? notaInstallments : installments);

            const { data: sale, error: saleError } = await supabase
                .from('sales')
                .insert([{
                    customer_id: customerId || null,
                    total_amount: total,
                    delivery_fee: deliveryFee,
                    discount: discount,
                    payment_method: payments.length > 0 ? payments.map(p => p.method).join(', ') : splitMethod,
                    installments: effectiveInstallments,
                    status: (payments.length > 0 ? payments.every(p => p.method !== 'nota') : splitMethod !== 'nota') ? 'completed' : 'pending',
                    user_id: user?.id,
                    source: saleSource === 'loja' ? 'Loja' : saleSource,
                    created_at: new Date(saleDate + 'T12:00:00').toISOString()
                }])
                .select()
                .single();

            if (saleError) throw saleError;

            // 2. Save Sale Items
            const saleItems = cart.map(item => ({
                sale_id: sale.id,
                product_id: item.id,
                quantity: item.quantity,
                unit_price: item.isMimo ? 0 : item.sale_price
            }));


            const { error: itemsError } = await supabase
                .from('sale_items')
                .insert(saleItems);

            if (itemsError) throw itemsError;

            // 2.1 Update Inventory (Decrement Stock for new items, Increment for returned)
            const stockUpdates = cart.map(async (item) => {
                const { data: currentProduct, error: fetchError } = await supabase
                    .from('products')
                    .select('quantity')
                    .eq('id', item.id)
                    .single();
                
                if (fetchError) {
                    console.error(`POS: Error fetching stock for product ${item.id}:`, fetchError);
                    return;
                }

                if (currentProduct) {
                    const newQuantity = Math.max(0, currentProduct.quantity - item.quantity);
                    const { error: updateError } = await supabase
                        .from('products')
                        .update({ quantity: newQuantity })
                        .eq('id', item.id);
                    
                    if (updateError) {
                        console.error(`POS: Error updating stock for product ${item.id}:`, updateError);
                    }
                }
            });

            // Increment stock for returned item
            if (operationMode === 'troca' && returnedItem) {
                const exchangeUpdate = async () => {
                    const { data: currentProduct } = await supabase
                        .from('products')
                        .select('quantity')
                        .eq('id', returnedItem.id)
                        .single();
                    
                    if (currentProduct) {
                        await supabase
                            .from('products')
                            .update({ quantity: currentProduct.quantity + (returnedItem.quantity || 1) })
                            .eq('id', returnedItem.id);
                    }
                };
                stockUpdates.push(exchangeUpdate());
            }

            await Promise.all(stockUpdates);



            // 3. Register Delivery if needed
            if (deliveryMethod === 'delivery' && deliveryDetails) {
                await addDelivery({
                    sale_id: sale.id,
                    customer_id: customerId || null,
                    address: deliveryDetails.address,
                    notes: deliveryDetails.items, // Saving products list in notes
                    driver_name: deliveryDetails.driverName,
                    driver_phone: deliveryDetails.driverPhone,
                    driver_plate: deliveryDetails.driverPlate,
                    delivery_fee: deliveryDetails.deliveryFee
                });
            }


            // 4. Register Financial Transactions (One for each payment)
            const paymentsToProcess = payments.length > 0 ? payments : [{ 
                method: splitMethod, 
                amount: total, 
                machine: ['credito', 'debito', 'pix'].includes(splitMethod) ? splitMachine : undefined,
                installments: splitMethod === 'nota' ? notaInstallments : (splitMethod === 'credito' ? installments : 1),
                dueDates: splitMethod === 'nota' ? (notaDueDates.length === notaInstallments ? notaDueDates : generateDueDates(notaInstallments)) : undefined
            }];

            for (const p of paymentsToProcess) {
                const fullPaymentMethod = p.machine ? `${p.method} - ${p.machine}` : p.method;
                const transactionDescription = operationMode === 'troca' 
                    ? `Troca: ${returnedItem?.name} por itens novos. Origem: ${saleSource === 'loja' ? 'balcão' : saleSource}`
                    : `Venda ${saleSource === 'loja' ? 'balcão' : 'origem: ' + saleSource}`;

                if (p.method === 'nota') {
                    const instCount = p.installments || 1;
                    const dates = p.dueDates && p.dueDates.length === instCount ? p.dueDates : generateDueDates(instCount);

                    if (instCount > 1) {
                        for (let i = 0; i < instCount; i++) {
                            const baseInstAmount = Math.floor((p.amount / instCount) * 100) / 100;
                            const instAmount = (i === instCount - 1)
                                ? Number((p.amount - (baseInstAmount * (instCount - 1))).toFixed(2))
                                : baseInstAmount;
                            const dueDate = dates[i] || getDefaultDueDate(30 * (i + 1));

                            await addTransaction({
                                description: `${transactionDescription} (Nota ${i + 1}/${instCount})`,
                                amount: instAmount,
                                type: 'income',
                                category: 'Vendas',
                                status: 'pending',
                                date: dueDate,
                                customerName: selectedCustomer,
                                paymentMethod: `nota (${i + 1}/${instCount})`,
                                sale_id: sale.id
                            });
                        }
                    } else {
                        const dueDate = dates[0] || getDefaultDueDate(30);
                        await addTransaction({
                            description: `${transactionDescription} (Nota)`,
                            amount: p.amount,
                            type: 'income',
                            category: 'Vendas',
                            status: 'pending',
                            date: dueDate,
                            customerName: selectedCustomer,
                            paymentMethod: 'nota',
                            sale_id: sale.id
                        });
                    }
                } else {
                    await addTransaction({
                        description: transactionDescription,
                        amount: p.amount,
                        type: 'income',
                        category: 'Vendas',
                        status: 'paid',
                        date: saleDate,
                        customerName: selectedCustomer,
                        paymentMethod: fullPaymentMethod,
                        sale_id: sale.id
                    });
                }
            }

            // Se a entrega foi grátis pro cliente (deliveryFee state === 0) 
            // mas o custo real da corrida existe (deliveryDetails.deliveryFee > 0), lançamos a despesa.
            if (deliveryMethod === 'delivery' && deliveryDetails && deliveryFee === 0 && deliveryDetails.deliveryFee > 0) {
                await addTransaction({
                    description: `Custo de Entrega - Venda #${sale.id.slice(0, 6)} (${deliveryDetails.driverName || 'Motorista'})`,
                    amount: deliveryDetails.deliveryFee,
                    type: 'expense',
                    category: 'Despesas Operacionais',
                    status: 'paid',
                    date: saleDate,
                    customerName: deliveryDetails.driverName || 'Entregador Parceiro',
                    paymentMethod: 'pix',
                    sale_id: sale.id
                });
            }

            // 5. Prepare Receipt Data
            const summaryPayment = paymentsToProcess.length > 1 
                ? 'Múltiplos Pagamentos' 
                : (paymentsToProcess[0].machine ? `${paymentsToProcess[0].method} - ${paymentsToProcess[0].machine}` : paymentsToProcess[0].method);

            setLastTransaction({
                id: sale.id,
                date: sale.created_at,
                items: [
                    ...cart.map(i => ({ name: `${i.name} ${i.isMimo ? '(MIMO)' : ''}`, quantity: i.quantity, price: i.isMimo ? 0 : i.sale_price })),
                    ...(returnedItem ? [{ name: `DEVOLUÇÃO: ${returnedItem.name}`, quantity: 1, price: -returnedItem.sale_price }] : []),
                    ...(deliveryFee > 0 ? [{ name: 'Taxa de Entrega', quantity: 1, price: deliveryFee }] : [])
                ],
                total: total,
                subtotal: subtotal + deliveryFee,
                discount: discount,
                paymentMethod: paymentsToProcess[0].method === 'credito' && installments > 1 
                    ? `Crédito (${installments}x)` 
                    : (paymentsToProcess[0].method === 'nota' && (paymentsToProcess[0].installments || 1) > 1 
                        ? `Nota (${paymentsToProcess[0].installments}x)` 
                        : summaryPayment),
                customerName: selectedCustomer,
                customerPhone: dbCustomers.find(c => c.name === selectedCustomer)?.phone || '',
                sellerName: userProfile?.full_name || user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Sistema'
            });


            // Show Receipt and Clear Cart
            setShowReceipt(true);
            setCart([]);
            setSelectedCustomer('Venda Balcão');
            setInstallments(1);
            setNotaInstallments(1);
            setNotaDueDates([getDefaultDueDate(30)]);
            setSelectedMachine('');
            setDeliveryMethod('retirada');
            setDeliveryDetails(null);
            setDeliveryFee(0);
            setSaleSource('loja');
            setOperationMode('venda');
            setReturnedItem(null);
            setSaleDate(getLocalDateString());

            // Refresh products to show updated stock
            const { data: updatedProducts } = await supabase.from('products').select('*, categories(name), colors(name), sizes(name)').gt('quantity', 0);

            if (updatedProducts) setProducts(updatedProducts);

        } catch (error) {
            console.error('Error processing sale:', error);
            alert('Erro ao processar venda no banco de dados.');
        } finally {
            setLoading(false);
        }
    };


    const handleCheckout = () => {
        if (cart.length === 0 && !returnedItem) return;

        // Validar se venda na nota tem cliente cadastrado
        const isNota = splitMethod === 'nota' || payments.some(p => p.method === 'nota');
        if (isNota && selectedCustomer === 'Venda Balcão') {
            alert('Atenção: Para realizar vendas na Nota (A Receber), selecione um cliente cadastrado.');
            return;
        }

        // Validar se o valor total foi atingido APENAS se o usuário começou a usar multi-pagamento
        const paidAmount = payments.reduce((acc, p) => acc + p.amount, 0);
        if (payments.length > 0 && total > 0 && paidAmount < (total - 0.01)) {
            alert(`O valor total dos pagamentos (R$ ${paidAmount.toFixed(2)}) é inferior ao total da venda (R$ ${total.toFixed(2)}). Faltam R$ ${(total - paidAmount).toFixed(2)}.`);
            return;
        }

        if (deliveryMethod === 'delivery' && !deliveryDetails) {
            handleDeliveryMethodChange('delivery');
            return;
        }

        confirmPayment();
    };

    // Handle Source Change
    const handleSourceChange = (sourceId: string) => {
        setSaleSource(sourceId);
        if (sourceId === 'loja') {
            setCart([]);
            return;
        }

        const item = malinhaItems.find(i => i.id === sourceId);
        if (item) {
            // In real app, we would fetch fresh product data
            // For now mapping what's in the malinha item
            const newCart = item.products?.map((p: any) => ({
                id: p.id,
                name: p.name,
                sale_price: p.sale_price,
                quantity: 100,
                quantity_needed: p.quantity,
                barcode: '000'

            })) || [];
            setCart(newCart);
        }
    };

    return (
        <div className="flex flex-col md:flex-row min-h-[calc(100vh-7rem)] md:h-[calc(100vh-6rem)] md:min-h-0 gap-4">
            {/* Catalog Section */}
            <div className="flex-1 flex flex-col min-w-0 gap-4 bg-white p-4 rounded-xl border border-neutral-200 min-h-[500px] md:min-h-0">
                {/* Source Selector */}
                <div className="mb-2 shrink-0">
                    <Select
                        options={[
                            { id: 'loja', name: 'Loja (Padrão)' },
                            ...malinhaItems.map(item => ({ id: item.id, name: `${item.type?.toUpperCase()} - ${item.title}` }))
                        ]}
                        value={saleSource}
                        valueType="id"
                        onChange={handleSourceChange}
                        placeholder="Selecione a origem"
                        icon={<Layers size={18} />}
                    />
                </div>

                <div className="flex flex-col gap-4 shrink-0">
                    <div className="flex p-1 bg-neutral-100 rounded-lg">
                        <button
                            onClick={() => setOperationMode('venda')}
                            className={`flex-1 py-2 text-sm font-bold rounded-md transition-all ${operationMode === 'venda' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-700'}`}
                        >
                            Nova Venda
                        </button>
                        <button
                            onClick={() => setOperationMode('troca')}
                            className={`flex-1 py-2 text-sm font-bold rounded-md transition-all ${operationMode === 'troca' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-700'}`}
                        >
                            Troca de Produto
                        </button>
                    </div>

                    <div className="relative">
                        <Search className="absolute left-3 top-3 text-neutral-500" size={20} />
                        <input
                            ref={(el) => { searchInputRef.current = el; }}
                            type="text"
                            placeholder="Buscar novo produto (Nome, Cor, Tam, Categoria)..."
                            className="w-full pl-10 pr-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-neutral-900 text-neutral-900 placeholder:text-neutral-500"
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                        />
                    </div>
                </div>

                {operationMode === 'troca' && (
                    <div className="bg-amber-50 border border-amber-200 p-2.5 rounded-xl shrink-0">
                        {returnedItem ? (
                            <div className="flex justify-between items-center bg-white p-2 rounded-lg border border-amber-300">
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                    <div className="h-9 w-9 bg-neutral-100 rounded overflow-hidden shrink-0">
                                        {returnedItem.image_url ? (
                                            <img src={returnedItem.image_url} alt={returnedItem.name} className="w-full h-full object-cover" />
                                        ) : (
                                            <div className="w-full h-full flex items-center justify-center text-[7px] text-neutral-400 font-bold">FOTO</div>
                                        )}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="text-xs font-bold text-neutral-900 truncate">
                                            <span className="text-amber-700 font-extrabold uppercase text-[10px] mr-1">Troca:</span> 
                                            {returnedItem.name}
                                        </p>
                                        <p className="text-[10px] text-neutral-500 truncate">
                                            {(returnedItem.colors?.name || returnedItem.color) ? `${returnedItem.colors?.name || returnedItem.color} | ` : ''}
                                            {returnedItem.sizes?.name || returnedItem.size || ''}
                                        </p>
                                    </div>
                                    <span className="text-xs font-black text-amber-600 shrink-0 mr-2">- R$ {returnedItem.sale_price}</span>
                                </div>
                                <button 
                                    onClick={() => setReturnedItem(null)} 
                                    className="text-xs font-bold text-amber-700 hover:text-amber-900 bg-amber-100 hover:bg-amber-200 px-2 py-1 rounded transition-colors shrink-0"
                                >
                                    Alterar
                                </button>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <h3 className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                                        <Tag size={14} />
                                        1. Selecione o Produto para Devolução (Troca)
                                    </h3>
                                </div>

                                {selectedCustomer !== 'Venda Balcão' ? (
                                    <div className="space-y-1">
                                        <p className="text-[9px] font-bold text-amber-700 uppercase">Histórico de Compras do Cliente</p>
                                        {historyLoading ? (
                                            <div className="text-center py-2 text-amber-600 text-xs">Carregando...</div>
                                        ) : customerHistory.length > 0 ? (
                                            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                                                {customerHistory.map((item, idx) => (
                                                    <button
                                                        key={`${item.id}-${idx}`}
                                                        onClick={() => {
                                                            setReturnedItem({ ...item, quantity: 1 });
                                                            setTimeout(() => searchInputRef.current?.focus(), 100);
                                                        }}
                                                        className="flex-shrink-0 w-24 bg-white border border-amber-200 p-1.5 rounded-lg hover:border-amber-400 transition-colors text-left"
                                                    >
                                                        <div className="h-12 w-full bg-neutral-100 rounded mb-1 overflow-hidden">
                                                            {item.image_url ? (
                                                                <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                                                            ) : (
                                                                <div className="w-full h-full flex items-center justify-center text-[7px] text-neutral-400">SEM FOTO</div>
                                                            )}
                                                        </div>
                                                        <p className="text-[9px] font-medium line-clamp-1 text-neutral-900">{item.name}</p>
                                                        <p className="text-[9px] font-bold text-neutral-900">R$ {item.sale_price}</p>
                                                    </button>
                                                ))}
                                            </div>
                                        ) : (
                                            <p className="text-xs text-amber-600">Nenhuma compra recente encontrada.</p>
                                        )}
                                    </div>
                                ) : (
                                    <div className="space-y-1.5">
                                        <div className="relative">
                                            <Search className="absolute left-2 top-2 text-amber-500" size={13} />
                                            <input
                                                type="text"
                                                placeholder="Buscar produto devolvido (Nome, cor, tamanho)..."
                                                className="w-full pl-7 pr-3 py-1 text-xs border border-amber-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500 bg-white"
                                                value={exchangeSearchTerm}
                                                onChange={e => setExchangeSearchTerm(e.target.value)}
                                            />
                                        </div>
                                        {exchangeSearchTerm && (
                                            <div className="max-h-40 overflow-y-auto divide-y divide-neutral-100 bg-white border border-amber-200 rounded-xl p-1 shadow-lg">
                                                {products.filter(p => {
                                                    const searchWords = exchangeSearchTerm.toLowerCase().split(/\s+/).filter(w => w.length > 0);
                                                    const searchableText = getSearchableText(p);
                                                    return searchWords.every(word => searchableText.includes(word));
                                                }).slice(0, 8).map(product => (
                                                    <button
                                                        key={product.id}
                                                        onClick={() => { 
                                                            setReturnedItem({ ...product, quantity: 1 }); 
                                                            setExchangeSearchTerm(''); 
                                                            setTimeout(() => searchInputRef.current?.focus(), 100);
                                                        }}
                                                        className="w-full text-left p-1.5 hover:bg-amber-50 rounded-lg flex items-center gap-2 transition-colors"
                                                    >
                                                        <div className="w-7 h-7 bg-neutral-100 rounded overflow-hidden shrink-0 flex items-center justify-center text-neutral-400 font-bold border border-neutral-200">
                                                            {product.image_url ? (
                                                                <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
                                                            ) : (
                                                                <span className="text-[7px] font-black opacity-40">FOTO</span>
                                                            )}
                                                        </div>
                                                        <div className="flex-1 min-w-0">
                                                            <p className="text-xs font-bold text-neutral-900 truncate">{product.name}</p>
                                                            <p className="text-[10px] text-neutral-500 truncate">
                                                                {product.colors?.name || product.color} | {product.sizes?.name || product.size}
                                                            </p>
                                                        </div>
                                                        <span className="text-xs font-black text-amber-800 shrink-0">
                                                            R$ {product.sale_price}
                                                        </span>
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                <div className="flex-1 min-h-0 overflow-y-auto pr-1">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {filteredProducts.map(product => (
                            <button
                                key={product.id}
                                onClick={() => addToCart(product)}
                                className="flex flex-row md:flex-col items-center md:items-start p-3 border border-neutral-200 rounded-lg hover:bg-neutral-50 transition-colors text-left gap-3 md:gap-0 w-full"
                            >
                                <div className="h-16 w-16 md:h-24 md:w-full bg-neutral-100 rounded-md md:mb-2 flex items-center justify-center text-neutral-400 font-bold shrink-0 overflow-hidden">
                                    {product.image_url ? (
                                        <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
                                    ) : (
                                        <span className="text-xs opacity-50">SEM FOTO</span>
                                    )}
                                </div>
                                <div className="flex flex-col flex-1 min-w-0 w-full">
                                    <span className="font-medium text-sm line-clamp-2 text-neutral-900 leading-tight mb-1">{product.name}</span>
                                    <div className="flex flex-wrap gap-x-2 text-[10px] text-neutral-500 mb-1">
                                        {(product.colors?.name || product.color) && <span>Cor: {product.colors?.name || product.color}</span>}
                                        {(product.sizes?.name || product.size) && <span>Tam: {product.sizes?.name || product.size}</span>}
                                    </div>
                                    <div className="flex items-center justify-between mt-auto pt-1 border-t border-neutral-50">
                                        <span className="font-bold text-neutral-900">R$ {product.sale_price}</span>
                                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${product.quantity <= 3 ? 'bg-amber-100 text-amber-700' : 'bg-neutral-100 text-neutral-600'}`}>
                                            Estq: {product.quantity}
                                        </span>
                                    </div>
                                </div>
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Cart Section */}
            <div className="w-full md:w-96 md:flex-none flex flex-col bg-white rounded-xl border border-neutral-200 shadow-sm overflow-hidden md:min-h-0">
                <div className="p-4 bg-neutral-50 border-b border-neutral-200 flex items-center gap-2 shrink-0">
                    <ShoppingCart size={20} className="text-neutral-900" />
                    <h2 className="font-bold text-neutral-900">Carrinho</h2>
                </div>

                <div className="flex-1 overflow-y-auto min-h-0">
                    {/* Configurations */}
                    <div className="p-4 bg-white border-b border-neutral-200 space-y-3">
                        <div>
                            <Select
                                label="Cliente"
                                options={[
                                    { id: 'Venda Balcão', name: 'Venda Balcão' },
                                    ...dbCustomers.map(c => ({ id: c.name, name: c.name }))
                                ]}
                                value={selectedCustomer}
                                valueType="id"
                                onChange={(val) => setSelectedCustomer(val)}
                                placeholder="Selecione o cliente"
                                icon={<User size={18} />}
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-neutral-400 uppercase tracking-widest mb-2 px-1">
                                Data da Venda
                            </label>
                            <div className="flex items-center gap-3 p-3 bg-white border border-neutral-200 rounded-xl transition-all duration-200 focus-within:border-neutral-900 focus-within:ring-4 focus-within:ring-neutral-900/5 hover:border-neutral-300">
                                <div className="text-neutral-400">
                                    <Calendar size={18} />
                                </div>
                                <input
                                    type="date"
                                    value={saleDate}
                                    onChange={(e) => setSaleDate(e.target.value)}
                                    className="flex-1 bg-transparent text-sm font-bold text-neutral-900 outline-none w-full"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wide mb-1">Entrega</label>
                            <div className="flex gap-2">
                                <button
                                    onClick={() => handleDeliveryMethodChange('retirada')}
                                    className={`flex-1 py-1.5 text-xs font-medium rounded border ${deliveryMethod === 'retirada' ? 'bg-neutral-900 text-white border-neutral-900' : 'bg-white text-neutral-600 border-neutral-300'}`}
                                >
                                    Retirada (Mãos)
                                </button>
                                <button
                                    onClick={() => handleDeliveryMethodChange('delivery')}
                                    className={`flex-1 py-1.5 text-xs font-medium rounded border ${deliveryMethod === 'delivery' ? 'bg-neutral-900 text-white border-neutral-900' : 'bg-white text-neutral-600 border-neutral-300'}`}
                                >
                                    Delivery
                                </button>
                            </div>
                            {deliveryMethod === 'delivery' && deliveryDetails && (
                                <div className="mt-2 p-2 bg-neutral-50 rounded border border-neutral-100 text-xs text-neutral-600">
                                    <div className="flex justify-between items-center mb-1">
                                        <span className="font-bold">Detalhes da Entrega</span>
                                        <button onClick={() => setShowDeliveryModal(true)} className="text-blue-600 hover:underline">Editar</button>
                                    </div>
                                    <p className="truncate">End: {deliveryDetails.address}</p>
                                    <p>Taxa: R$ {deliveryDetails.deliveryFee.toFixed(2)} ({deliveryFee > 0 ? 'Incluída no total' : 'Loja paga / Grátis'})</p>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Cart Items */}
                    <div className="p-4 space-y-4">
                        {cart.map(item => (
                            <div key={item.cart_id} className="flex flex-col gap-2 bg-white border border-neutral-100 p-2 rounded shadow-sm">
                                <div className="flex justify-between items-start">
                                    <div className="flex-1 min-w-0 pr-2">
                                        <p className="text-sm font-medium text-neutral-900 line-clamp-2">{item.name}</p>
                                        <p className={`text-xs ${item.isMimo ? 'text-green-600 font-bold' : 'text-neutral-500'}`}>
                                            {item.isMimo ? 'R$ 0.00 (Mimo)' : `R$ ${item.sale_price} un.`}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                        <button onClick={() => updateQuantity(item.cart_id, -1)} className="p-1 rounded bg-neutral-100 hover:bg-neutral-200 text-neutral-900">
                                            <Minus size={14} />
                                        </button>
                                        <span className="text-sm font-bold w-6 text-center text-neutral-900">{item.quantity}</span>
                                        <button onClick={() => updateQuantity(item.cart_id, 1)} className="p-1 rounded bg-neutral-100 hover:bg-neutral-200 text-neutral-900">
                                            <Plus size={14} />
                                        </button>
                                        <button onClick={() => removeFromCart(item.cart_id)} className="p-1 text-red-500 hover:bg-red-50 rounded ml-1">
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 mt-1 border-t border-neutral-100 pt-2">
                                    <label className="flex items-center gap-2 cursor-pointer bg-neutral-50 px-2 py-1 rounded hover:bg-neutral-100 transition-colors">
                                        <input type="checkbox" checked={item.isMimo} onChange={() => toggleMimo(item.cart_id)} className="rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900 w-3.5 h-3.5" />
                                        <span className="text-xs font-bold text-neutral-600">Peça de Mimo (Brinde)</span>
                                    </label>
                                </div>
                            </div>
                        ))}

                        {/* Show Returned Item in Cart */}
                        {operationMode === 'troca' && returnedItem && (
                            <div className="flex flex-col gap-2 bg-amber-50 border border-amber-200 p-2 rounded shadow-sm">
                                <div className="flex justify-between items-start">
                                    <div className="flex-1 min-w-0 pr-2">
                                        <p className="text-xs font-bold text-amber-800 uppercase tracking-tighter mb-1">Peça Devolvida</p>
                                        <p className="text-sm font-medium text-neutral-900 line-clamp-2">{returnedItem.name}</p>
                                        <p className="text-xs font-bold text-amber-600">- R$ {returnedItem.sale_price} (Troca)</p>
                                    </div>
                                    <button onClick={() => setReturnedItem(null)} className="p-1 text-amber-700 hover:bg-amber-100 rounded">
                                        <Trash2 size={16} />
                                    </button>
                                </div>
                            </div>
                        )}

                        {deliveryFee > 0 && (
                            <div className="flex justify-between items-center bg-blue-50 p-2 rounded border border-blue-100">
                                <div className="flex items-center gap-2">
                                    <Truck size={16} className="text-blue-600" />
                                    <p className="text-sm font-medium text-blue-900">Taxa de Entrega</p>
                                </div>
                                <span className="text-sm font-bold text-blue-900">R$ {deliveryFee.toFixed(2)}</span>
                            </div>
                        )}
                        {cart.length === 0 && !returnedItem && (
                            <div className="text-center text-neutral-500 py-10 font-medium">Carrinho vazio</div>
                        )}
                    </div>

                    {/* Summary & Multi-Payment Details */}
                    <div className="p-4 bg-neutral-50 border-t border-neutral-200 space-y-4">
                        {operationMode === 'troca' ? (
                            <div className="space-y-1 bg-white p-2.5 rounded-lg border border-amber-200 text-xs">
                                <div className="flex justify-between text-neutral-600">
                                    <span>Novas Peças ({cart.reduce((acc: number, item: any) => acc + item.quantity, 0)} itens)</span>
                                    <span className="font-medium">R$ {itemsTotal.toFixed(2)}</span>
                                </div>
                                <div className="flex justify-between text-amber-700 font-medium">
                                    <span>Peça Devolvida (Crédito)</span>
                                    <span>- R$ {returnedTotal.toFixed(2)}</span>
                                </div>
                                <div className="flex justify-between text-neutral-900 font-bold pt-1 border-t border-neutral-100">
                                    <span>Subtotal Líquido</span>
                                    <span>R$ {netDifference.toFixed(2)}</span>
                                </div>
                            </div>
                        ) : (
                            <div className="flex justify-between items-center text-xs text-neutral-500">
                                <span>Subtotal Produtos</span>
                                <span>R$ {itemsTotal.toFixed(2)}</span>
                            </div>
                        )}

                        <div className="flex justify-between items-center gap-4 py-1">
                            <span className="text-xs font-bold text-neutral-500 uppercase">Desconto</span>
                            <div className="relative flex-1 max-w-[120px]">
                                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-neutral-400">R$</span>
                                <input 
                                    type="number"
                                    value={discount || ''}
                                    onChange={(e) => setDiscount(Number(e.target.value))}
                                    className="w-full pl-7 pr-2 py-1 text-right text-sm font-bold border border-neutral-200 rounded focus:ring-1 focus:ring-neutral-900 outline-none"
                                    placeholder="0,00"
                                />
                            </div>
                        </div>

                        {customerCredit > 0 ? (
                            <div className="p-3 bg-amber-50 border border-amber-300 rounded-lg text-center space-y-1">
                                <span className="text-xs font-bold text-amber-800 uppercase tracking-wide">Crédito a Devolver ao Cliente</span>
                                <p className="text-xl font-black text-amber-900">R$ {customerCredit.toFixed(2)}</p>
                                <p className="text-[10px] text-amber-700">O cliente possui um saldo credor nesta troca.</p>
                            </div>
                        ) : (
                            <div className="flex justify-between items-center text-lg font-bold text-neutral-900 pt-1 border-t border-neutral-100 mt-1">
                                <span>{operationMode === 'troca' ? 'Diferença a Pagar' : `Total (${cart.reduce((acc: number, item: any) => acc + item.quantity, 0)} itens)`}</span>
                                <span>R$ {total.toFixed(2)}</span>
                            </div>
                        )}
                        
                        {/* Multi-Payment Section */}
                        {total > 0 && (
                            <div className="mt-4 pt-4 border-t border-neutral-200 space-y-3">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">Pagamentos Adicionados</h4>
                                    <span className="text-[10px] font-bold text-neutral-500">
                                        {payments.reduce((acc, p) => acc + p.amount, 0) >= total 
                                            ? `Concluído (Troco: R$ ${(payments.reduce((acc, p) => acc + p.amount, 0) - total).toFixed(2)})`
                                            : `Falta: R$ ${(total - payments.reduce((acc, p) => acc + p.amount, 0)).toFixed(2)}`
                                        }
                                    </span>
                                </div>
                                
                                {payments.length > 0 && (
                                    <div className="max-h-36 overflow-y-auto space-y-2 pr-1">
                                        {payments.map((p, idx) => (
                                            <div key={idx} className="flex items-center justify-between bg-white border border-neutral-200 p-2 rounded text-xs gap-2">
                                                <div className="flex flex-col flex-1 min-w-0">
                                                    <span className="font-bold text-neutral-900 uppercase truncate">
                                                        {p.method} {p.installments && p.installments > 1 ? `(${p.installments}x)` : ''}
                                                    </span>
                                                    {p.machine && <span className="text-[10px] text-neutral-500 truncate">{p.machine}</span>}
                                                    {p.dueDates && p.dueDates.length > 0 && (
                                                        <span className="text-[10px] text-amber-700 font-medium">
                                                            Venc: {p.dueDates.length === 1 ? p.dueDates[0] : `${p.dueDates[0]} (+${p.dueDates.length - 1} parc)`}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xs text-neutral-400">R$</span>
                                                    <input 
                                                        type="number"
                                                        step="0.01"
                                                        value={p.amount}
                                                        onChange={(e) => {
                                                            const val = parseFloat(e.target.value) || 0;
                                                            setPayments(prev => prev.map((item, i) => i === idx ? { ...item, amount: val } : item));
                                                        }}
                                                        className="w-20 px-1.5 py-1 text-right font-bold text-neutral-900 border border-neutral-200 rounded focus:ring-1 focus:ring-neutral-900 outline-none"
                                                    />
                                                    <button 
                                                        onClick={() => setPayments(prev => prev.filter((_, i) => i !== idx))}
                                                        className="text-red-500 hover:text-red-700 p-1"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <div className="space-y-2 pt-1 bg-white p-2 rounded-lg border border-neutral-200">
                                    <div className="text-[10px] font-bold text-neutral-400 uppercase">Forma de Pagamento</div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <select
                                            value={splitMethod}
                                            onChange={(e) => {
                                                const method = e.target.value;
                                                setSplitMethod(method);
                                                if (method === 'nota' && notaDueDates.length === 0) {
                                                    setNotaDueDates(generateDueDates(notaInstallments));
                                                }
                                            }}
                                            className="px-2 py-1.5 text-xs font-bold border border-neutral-300 rounded-lg bg-neutral-50 text-neutral-900 outline-none focus:ring-1 focus:ring-neutral-900"
                                        >
                                            <option value="pix">Pix</option>
                                            <option value="dinheiro">Dinheiro</option>
                                            <option value="credito">C. Crédito</option>
                                            <option value="debito">C. Débito</option>
                                            <option value="nota">Nota (A Receber)</option>
                                        </select>

                                        {['credito', 'debito', 'pix'].includes(splitMethod) ? (
                                            <select
                                                value={splitMachine}
                                                onChange={(e) => setSplitMachine(e.target.value)}
                                                className="px-2 py-1.5 text-xs border border-neutral-300 rounded-lg bg-neutral-50 text-neutral-900 outline-none focus:ring-1 focus:ring-neutral-900"
                                            >
                                                <option value="">Sem máquina</option>
                                                {dbMachines.map(m => (
                                                    <option key={m.id} value={m.name}>{m.name}</option>
                                                ))}
                                            </select>
                                        ) : (
                                            <div className="text-[10px] text-neutral-400 flex items-center justify-center font-medium">--</div>
                                        )}
                                    </div>

                                    {splitMethod === 'credito' && (
                                        <div className="flex items-center gap-2 pt-1">
                                            <label className="text-[10px] font-bold text-neutral-500 uppercase">Parcelas:</label>
                                            <select
                                                value={installments.toString()}
                                                onChange={(e) => setInstallments(parseInt(e.target.value))}
                                                className="px-2 py-1 text-xs font-bold border border-neutral-300 rounded bg-neutral-50 text-neutral-900 outline-none"
                                            >
                                                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(num => (
                                                    <option key={num} value={num.toString()}>{num}x (R$ {(total / num).toFixed(2)}/parc)</option>
                                                ))}
                                            </select>
                                        </div>
                                    )}

                                    {splitMethod === 'nota' && (
                                        <div className="space-y-2 pt-1 border-t border-neutral-100">
                                            <div className="flex items-center gap-2">
                                                <label className="text-[10px] font-bold text-neutral-500 uppercase whitespace-nowrap">Parcelas na Nota:</label>
                                                <select
                                                    value={notaInstallments.toString()}
                                                    onChange={(e) => {
                                                        const count = parseInt(e.target.value);
                                                        setNotaInstallments(count);
                                                        setNotaDueDates(generateDueDates(count));
                                                    }}
                                                    className="flex-1 px-2 py-1 text-xs font-bold border border-neutral-300 rounded bg-neutral-50 text-neutral-900 outline-none"
                                                >
                                                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(num => {
                                                        const remaining = total - payments.reduce((acc, p) => acc + p.amount, 0);
                                                        const val = customPaymentAmount ? parseFloat(customPaymentAmount) : Math.max(0, remaining);
                                                        return (
                                                            <option key={num} value={num.toString()}>
                                                                {num === 1 ? `1x À vista (R$ ${val.toFixed(2)})` : `${num}x de R$ ${(val / num).toFixed(2)}`}
                                                            </option>
                                                        );
                                                    })}
                                                </select>
                                            </div>

                                            <div className="bg-amber-50/70 p-2.5 rounded-lg border border-amber-200/80 space-y-1.5">
                                                <span className="text-[10px] font-bold text-amber-900 uppercase block">
                                                    {notaInstallments === 1 ? 'Data de Recebimento da Nota:' : 'Datas de Vencimento das Parcelas:'}
                                                </span>
                                                {notaInstallments === 1 ? (
                                                    <input
                                                        type="date"
                                                        value={notaDueDates[0] || getDefaultDueDate(30)}
                                                        onChange={(e) => setNotaDueDates([e.target.value])}
                                                        className="w-full px-2 py-1 text-xs font-medium border border-neutral-300 rounded bg-white text-neutral-900 outline-none focus:ring-1 focus:ring-neutral-900"
                                                    />
                                                ) : (
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-1">
                                                        {Array.from({ length: notaInstallments }).map((_, i) => (
                                                            <div key={i} className="flex items-center gap-1.5 bg-white p-1 rounded border border-neutral-200 text-[11px]">
                                                                <span className="font-bold text-neutral-600 whitespace-nowrap">{i + 1}ª:</span>
                                                                <input
                                                                    type="date"
                                                                    value={notaDueDates[i] || getDefaultDueDate(30 * (i + 1))}
                                                                    onChange={(e) => {
                                                                        const updated = [...(notaDueDates.length === notaInstallments ? notaDueDates : generateDueDates(notaInstallments))];
                                                                        updated[i] = e.target.value;
                                                                        setNotaDueDates(updated);
                                                                    }}
                                                                    className="w-full bg-transparent text-neutral-900 font-medium text-xs outline-none"
                                                                />
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                    <div className="flex items-center gap-2">
                                        <div className="relative flex-1">
                                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-neutral-400 font-bold">R$</span>
                                            <input
                                                type="number"
                                                step="0.01"
                                                placeholder={(total - payments.reduce((acc, p) => acc + p.amount, 0)).toFixed(2)}
                                                value={customPaymentAmount}
                                                onChange={(e) => setCustomPaymentAmount(e.target.value)}
                                                className="w-full pl-8 pr-2 py-1.5 text-xs font-bold border border-neutral-300 rounded-lg outline-none focus:ring-1 focus:ring-neutral-900 bg-white"
                                            />
                                        </div>
                                        <button 
                                            onClick={() => {
                                                const remaining = total - payments.reduce((acc, p) => acc + p.amount, 0);
                                                const valToAdd = customPaymentAmount ? parseFloat(customPaymentAmount) : Math.max(0, remaining);
                                                if (valToAdd <= 0) return;

                                                const currentDueDates = notaDueDates.length === notaInstallments ? notaDueDates : generateDueDates(notaInstallments);

                                                setPayments(prev => [...prev, { 
                                                    method: splitMethod, 
                                                    amount: valToAdd,
                                                    machine: ['credito', 'debito', 'pix'].includes(splitMethod) ? (splitMachine || selectedMachine) : undefined,
                                                    installments: splitMethod === 'nota' ? notaInstallments : (splitMethod === 'credito' ? installments : 1),
                                                    dueDates: splitMethod === 'nota' ? currentDueDates : undefined
                                                }]);
                                                setCustomPaymentAmount('');
                                            }}
                                            className="px-3 py-1.5 bg-neutral-900 text-white rounded-lg text-xs font-bold hover:bg-neutral-800 transition-colors whitespace-nowrap flex items-center gap-1"
                                        >
                                            <Plus size={14} /> Adicionar
                                        </button>
                                    </div>

                                    {payments.length > 0 && (
                                        <button 
                                            onClick={() => setPayments([])}
                                            className="w-full text-right text-[10px] text-neutral-400 hover:text-red-500 transition-colors"
                                        >
                                            Limpar pagamentos adicionados
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Fixed Bottom Action Bar */}
                <div className="p-4 bg-white border-t border-neutral-200 shrink-0 space-y-2">
                    {payments.length > 0 && total > 0 && (
                        <div className="flex justify-between items-center text-xs font-bold px-1">
                            <span className="text-neutral-500">Status Pgto:</span>
                            {payments.reduce((acc, p) => acc + p.amount, 0) >= total ? (
                                <span className="text-emerald-600 font-extrabold">Concluído</span>
                            ) : (
                                <span className="text-amber-600 font-extrabold">Falta R$ {(total - payments.reduce((acc, p) => acc + p.amount, 0)).toFixed(2)}</span>
                            )}
                        </div>
                    )}
                    <button
                        onClick={handleCheckout}
                        disabled={(cart.length === 0 && !returnedItem) || loading}
                        className="w-full bg-neutral-900 text-white py-3 rounded-lg font-bold hover:bg-neutral-800 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm transition-all"
                    >
                        {loading ? 'Processando...' : 'Finalizar Venda'}
                    </button>
                </div>
            </div>


            {/* Delivery Modal */}
            <DeliveryFormModal
                isOpen={showDeliveryModal}
                onClose={() => {
                    setShowDeliveryModal(false);
                    if (!deliveryDetails) setDeliveryMethod('retirada'); 
                }}
                onSubmit={handleDeliverySubmit}
                initialData={deliveryDetails || {
                    customer: selectedCustomer !== 'Venda Balcão' ? selectedCustomer : '',
                    items: cart.map(i => `${i.quantity}x ${i.name}`).join(', '),
                    address: dbCustomers.find(c => c.name === selectedCustomer)?.address || '',
                    driverName: '',
                    driverPhone: '',
                    driverPlate: '',
                    deliveryFee: 0
                }}

            />


            {/* Fiscal Coupon Modal */}
            {lastTransaction && (
                <FiscalCoupon
                    isOpen={showReceipt}
                    onClose={() => setShowReceipt(false)}
                    data={lastTransaction}
                />
            )}
        </div>
    );
}
