
        // PO & Del Tab Functions - Global Scope
        let selectedSizeGroupRecord = null;
        let sizeGroupsById = {};
        let poOverviewColorTargets = new Map();
        let poOverviewColorNames = [];
        let poOverviewCurrencies = new Map();
        let poOverviewFobPriceINR = null;
        let poOverviewFobPrice = 0;
        let poOverviewSummaryVisible = true;
        let poOverviewSummaryListenersAttached = false;
        let poOverviewSummaryTabActive = false;
        let poOverviewSummaryClosed = false;
        const poDeliverySavePromises = new Map();

        function buildPOSizePercentageRow(poId, sizes, sizeTotals, total) {
            let sizeCells = '';
            for (let index = 0; index < 8; index++) {
                const size = sizes[index];
                const percent = total && size ? ((Number(sizeTotals[size] || 0) / total) * 100).toFixed(1) : '0.0';
                sizeCells += '<td style="padding: 4px 8px 10px; text-align: center;"><span style="display: inline-block; min-width: 44px; padding: 3px 7px; border: 1px solid #e2e8f0; border-radius: 999px; background: white; color: #475569; font-size: 11px;">' + percent + '%</span></td>';
            }
            return '<tr id="po-percent-' + poId + '" style="background: #f8fafc; display: none;">' +
                '<td colspan="4" style="padding: 4px 8px 10px 16px; font-size: 12px; color: #64748b;">Size mix</td>' +
                sizeCells +
                '<td style="padding: 4px 8px 10px; text-align: center;"><span style="display: inline-block; min-width: 44px; padding: 3px 7px; border: 1px solid #e2e8f0; border-radius: 999px; background: white; color: #475569; font-size: 11px;">' + (total ? '100.0%' : '0.0%') + '</span></td>' +
                '<td></td></tr>';
        }

        function setPurchaseOrderSizeHeaders(sizes) {
            for (let index = 1; index <= 8; index++) {
                const header = document.getElementById('size-header-' + index);
                if (header) header.textContent = sizes[index - 1] || '-';
            }
        }

        function renderPOMainSummary(poId, sizeTotals) {
            const row = document.querySelector(`tr[data-supabase-po-id="${poId}"]`);
            if (!row) return;
            const prices = {};
            document.querySelectorAll(`[data-po-size-price="${poId}"]`).forEach(input => {
                prices[input.dataset.size] = Number(input.value || 0);
            });
            const currency = row.dataset.poCurrency || '';
            let totalQuantity = 0;
            let totalValue = 0;
            row.querySelectorAll('[data-po-size-total]').forEach(cell => {
                const size = cell.dataset.size;
                const quantity = Number(sizeTotals[size] || 0);
                const price = Number(prices[size] || 0);
                totalQuantity += quantity;
                totalValue += quantity * price;
                cell.dataset.quantity = String(quantity);
                cell.innerHTML = `<strong>${quantity.toLocaleString()}</strong><small style="display:block;margin-top:4px;color:#64748b;font-size:10px;">${price ? `${escapeStyleOrderHtml(currency)} ${price.toFixed(2)} / pc` : 'Price not set'}</small>`;
            });
            const totalCell = document.getElementById(`po-main-total-${poId}`);
            if (totalCell) {
                totalCell.innerHTML = `<strong>${totalQuantity.toLocaleString()} pcs</strong><small style="display:block;margin-top:4px;color:#64748b;font-size:10px;">${escapeStyleOrderHtml(currency)} ${totalValue.toFixed(2)}</small>`;
            }
        }

            function renderPOOverviewCornerSummary() {
                const panel = ensurePOOverviewCornerSummary();
                const enteredByColor = new Map();
                const amountByColorCurrency = new Map();
                const amountByCurrency = new Map();
                const pricesByPO = new Map();

                document.querySelectorAll('[data-po-size-price]').forEach(input => {
                    if (!pricesByPO.has(input.dataset.poSizePrice)) pricesByPO.set(input.dataset.poSizePrice, {});
                    pricesByPO.get(input.dataset.poSizePrice)[input.dataset.size] = Number(input.value || 0);
                });

                document.querySelectorAll('tr[data-po-id][data-po-schedule-id]').forEach(row => {
                    const color = String(row.querySelector('[data-schedule-color]')?.value || '').trim();
                    if (!color) return;
                    const colorKey = color.toLocaleLowerCase();
                    if (!enteredByColor.has(colorKey)) enteredByColor.set(colorKey, { name: color, quantity: 0 });
                    const colorTotal = enteredByColor.get(colorKey);
                    const prices = pricesByPO.get(row.dataset.poId) || {};
                    const currency = poOverviewCurrencies.get(row.dataset.poId) || '—';
                    let colorAmount = amountByColorCurrency.get(colorKey);
                    if (!colorAmount) {
                        colorAmount = new Map();
                        amountByColorCurrency.set(colorKey, colorAmount);
                    }
                    row.querySelectorAll('[data-schedule-size]').forEach(input => {
                        const quantity = Math.max(0, Number(input.value) || 0);
                        colorTotal.quantity += quantity;
                        const amount = quantity * Number(prices[input.dataset.scheduleSize] || 0);
                        colorAmount.set(currency, (colorAmount.get(currency) || 0) + amount);
                        amountByCurrency.set(currency, (amountByCurrency.get(currency) || 0) + amount);
                    });
                });

                const allColorKeys = new Set([
                    ...poOverviewColorTargets.keys(),
                    ...enteredByColor.keys()
                ]);
                const colorRows = [...allColorKeys].map(colorKey => {
                    const target = poOverviewColorTargets.get(colorKey);
                    const entered = enteredByColor.get(colorKey);
                    const orderedQty = Number(target?.quantity || 0);
                    const enteredQty = Number(entered?.quantity || 0);
                    const remaining = orderedQty - enteredQty;
                    const name = target?.name || entered?.name || colorKey;
                    const amounts = amountByColorCurrency.get(colorKey) || new Map();
                    const amountText = [...amounts]
                        .map(([currency, amount]) => `${escapeStyleOrderHtml(currency)} ${amount.toFixed(2)}`)
                        .join(' · ') || '—';
                    return `<tr>
                        <td style="padding:6px 4px;color:#334155;">${escapeStyleOrderHtml(name)}</td>
                        <td style="padding:6px 4px;text-align:right;">${orderedQty.toLocaleString()}</td>
                        <td style="padding:6px 4px;text-align:right;">${enteredQty.toLocaleString()}</td>
                        <td style="padding:6px 4px;text-align:right;color:${remaining < 0 ? '#b91c1c' : remaining === 0 ? '#047857' : '#b45309'};">${remaining.toLocaleString()}</td>
                        <td style="padding:6px 4px;text-align:right;white-space:nowrap;">${amountText}</td>
                    </tr>`;
                }).join('');
                const grandAmount = [...amountByCurrency]
                    .map(([currency, amount]) => `${escapeStyleOrderHtml(currency)} ${amount.toFixed(2)}`)
                    .join(' · ') || '—';
                const overviewFobPrice = poOverviewFobPriceINR === null
                    ? '—'
                    : new Intl.NumberFormat('en-IN', {
                        style: 'currency',
                        currency: 'INR',
                        maximumFractionDigits: 2
                    }).format(poOverviewFobPriceINR);

                panel.innerHTML = `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px;background:#0f766e;color:#fff;border-radius:10px 10px 0 0;">
                        <strong style="font-size:14px;">Style Overview &amp; PO Summary</strong>
                        <div style="display:flex;align-items:center;gap:8px;">
                            <button type="button" data-po-summary-toggle aria-label="${poOverviewSummaryVisible ? 'Minimize' : 'Expand'} summary" style="border:0;background:transparent;color:#fff;font-size:18px;cursor:pointer;">${poOverviewSummaryVisible ? '−' : '+'}</button>
                            <button type="button" onclick="window.closePOOverviewSummary()" aria-label="Close summary" title="Close summary" style="border:0;background:transparent;color:#fff;font-size:20px;line-height:1;cursor:pointer;">&times;</button>
                        </div>
                    </div>
                    <div style="display:${poOverviewSummaryVisible ? 'block' : 'none'};padding:10px 12px 12px;">
                        <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;">
                            <strong>Overview FOB Price (INR)</strong><strong>${escapeStyleOrderHtml(overviewFobPrice)}</strong>
                        </div>
                        <div style="max-height:240px;overflow:auto;">
                            <table style="width:100%;border-collapse:collapse;font-size:12px;">
                                <thead><tr style="color:#64748b;border-bottom:1px solid #e2e8f0;">
                                    <th style="padding:6px 4px;text-align:left;">Color</th>
                                    <th style="padding:6px 4px;text-align:right;">Overview Qty</th>
                                    <th style="padding:6px 4px;text-align:right;">This Style Entered</th>
                                    <th style="padding:6px 4px;text-align:right;">Remaining</th>
                                    <th style="padding:6px 4px;text-align:right;">Value</th>
                                </tr></thead>
                                <tbody>${colorRows || '<tr><td colspan="5" style="padding:10px 4px;text-align:center;color:#64748b;">No Overview colors found.</td></tr>'}</tbody>
                            </table>
                        </div>
                        <div style="display:flex;justify-content:space-between;gap:8px;margin-top:10px;padding-top:9px;border-top:1px solid #e2e8f0;font-size:12px;font-weight:700;color:#0f172a;">
                            <span>Total PO value</span><span style="text-align:right;">${grandAmount}</span>
                        </div>
                        <div style="margin-top:6px;color:#64748b;font-size:11px;">Partial quantity is allowed. Remaining shows quantity yet to be assigned; quantities above the color order are blocked.</div>
                    </div>`;
                panel.style.display = poOverviewSummaryTabActive && !poOverviewSummaryClosed ? 'block' : 'none';
                const reopenButton = document.getElementById('po-overview-summary-reopen');
                if (reopenButton) reopenButton.style.display = poOverviewSummaryTabActive && poOverviewSummaryClosed ? 'block' : 'none';
                panel.querySelector('[data-po-summary-toggle]')?.addEventListener('click', () => {
                    poOverviewSummaryVisible = !poOverviewSummaryVisible;
                    renderPOOverviewCornerSummary();
                });
            }

            function ensurePOOverviewCornerSummary() {
                let panel = document.getElementById('po-overview-corner-summary');
                if (!panel) {
                    panel = document.createElement('aside');
                    panel.id = 'po-overview-corner-summary';
                    panel.setAttribute('aria-live', 'polite');
                    panel.style.cssText = 'display:none;position:fixed;right:20px;bottom:20px;width:min(560px,calc(100vw - 32px));max-height:55vh;overflow:hidden;background:#fff;border:1px solid #cbd5e1;border-radius:10px;box-shadow:0 12px 32px rgba(15,23,42,.24);z-index:10050;font-family:inherit;';
                    document.body.appendChild(panel);
                }
                if (!document.getElementById('po-overview-summary-reopen')) {
                    const reopenButton = document.createElement('button');
                    reopenButton.id = 'po-overview-summary-reopen';
                    reopenButton.type = 'button';
                    reopenButton.textContent = 'Show PO Summary';
                    reopenButton.setAttribute('aria-label', 'Reopen PO summary');
                    reopenButton.style.cssText = 'display:none;position:fixed;right:20px;bottom:20px;padding:10px 14px;background:#0f766e;color:#fff;border:0;border-radius:8px;box-shadow:0 8px 20px rgba(15,23,42,.2);font-family:inherit;font-size:13px;font-weight:600;cursor:pointer;z-index:10050;';
                    reopenButton.addEventListener('click', () => window.openPOOverviewSummary());
                    document.body.appendChild(reopenButton);
                }
                if (!poOverviewSummaryListenersAttached) {
                    document.addEventListener('input', event => {
                        if (event.target?.matches('[data-schedule-size], [data-po-size-price]')) {
                            const input = event.target;
                            if (!validateLivePOSummaryInput(input)) {
                                renderPOOverviewCornerSummary();
                                return;
                            }
                            const scheduleRow = input.closest('tr[data-po-schedule-id]');
                            if (scheduleRow) scheduleRow.dataset.poDirty = 'true';
                            const poId = scheduleRow?.dataset.poId || input.dataset.poSizePrice;
                            if (poId) {
                                const liveSizeTotals = {};
                                document.querySelectorAll(`tr[data-po-id="${poId}"][data-po-schedule-id] [data-schedule-size]`).forEach(sizeInput => {
                                    const size = sizeInput.dataset.scheduleSize;
                                    liveSizeTotals[size] = (liveSizeTotals[size] || 0) + (Math.max(0, parseInt(sizeInput.value, 10) || 0));
                                });
                                renderPOMainSummary(poId, liveSizeTotals);
                            }
                            renderPOOverviewCornerSummary();
                        }
                    });
                    document.addEventListener('change', event => {
                        if (event.target?.matches('[data-schedule-color]')) {
                            renderPOOverviewCornerSummary();
                        }
                    });
                    poOverviewSummaryListenersAttached = true;
                }
                return panel;
            }

            window.setPOOverviewSummaryVisible = function(visible) {
                poOverviewSummaryTabActive = Boolean(visible);
                const panel = document.getElementById('po-overview-corner-summary');
                const reopenButton = document.getElementById('po-overview-summary-reopen');
                if (!poOverviewSummaryTabActive) {
                    if (panel) panel.style.display = 'none';
                    if (reopenButton) reopenButton.style.display = 'none';
                    return;
                }
                if (poOverviewSummaryClosed) {
                    if (panel) panel.style.display = 'none';
                    if (reopenButton) reopenButton.style.display = 'block';
                    return;
                }
                if (panel) renderPOOverviewCornerSummary();
            };

            window.closePOOverviewSummary = function() {
                poOverviewSummaryClosed = true;
                const panel = document.getElementById('po-overview-corner-summary');
                const reopenButton = document.getElementById('po-overview-summary-reopen');
                if (panel) panel.style.display = 'none';
                if (reopenButton) reopenButton.style.display = poOverviewSummaryTabActive ? 'block' : 'none';
            };

            window.openPOOverviewSummary = function() {
                poOverviewSummaryClosed = false;
                const reopenButton = document.getElementById('po-overview-summary-reopen');
                if (reopenButton) reopenButton.style.display = 'none';
                if (poOverviewSummaryTabActive) renderPOOverviewCornerSummary();
            };

            function getPODeliverySizes(po) {
            return Array.isArray(po.size_group_sizes) && po.size_group_sizes.length
                ? po.size_group_sizes
                : [];
        }

        function getPODeliverySizeQuantities(inputs) {
            const quantities = {};
            let total = 0;
            inputs.forEach(input => {
                const size = input.dataset.scheduleSize || input.dataset.size;
                const quantity = Math.max(0, parseInt(input.value, 10) || 0);
                if (size) {
                    quantities[size] = quantity;
                    total += quantity;
                }
            });
            return { quantities, total };
        }

        function getEnteredStyleColorQuantity(colorKey) {
            let total = 0;
            document.querySelectorAll('tr[data-po-id][data-po-schedule-id]').forEach(row => {
                const rowColor = String(row.querySelector('[data-schedule-color]')?.value || '').trim().toLocaleLowerCase();
                if (rowColor !== colorKey) return;
                row.querySelectorAll('[data-schedule-size]').forEach(input => {
                    total += Math.max(0, parseInt(input.value, 10) || 0);
                });
            });
            return total;
        }

        function validateLivePOSummaryInput(input) {
            const previousValue = input.dataset.lastValidValue ?? '';
            const enteredValue = input.value.trim();
            const numericValue = enteredValue === '' ? 0 : Number(enteredValue);
            let errorMessage = '';

            if (input.matches('[data-schedule-size]')) {
                const row = input.closest('tr[data-po-id][data-po-schedule-id]');
                const color = String(row?.querySelector('[data-schedule-color]')?.value || '').trim();
                const colorKey = color.toLocaleLowerCase();
                const target = poOverviewColorTargets.get(colorKey);
                if (!Number.isFinite(numericValue) || numericValue < 0 || !Number.isInteger(numericValue)) {
                    errorMessage = 'Enter a whole, non-negative quantity.';
                } else if (!target) {
                    errorMessage = 'Select a color from this Style Order Overview before entering quantity.';
                } else {
                    const currentTotal = getEnteredStyleColorQuantity(colorKey);
                    const previousQuantity = Math.max(0, parseInt(previousValue, 10) || 0);
                    const previousTotal = currentTotal - numericValue + previousQuantity;
                    if (currentTotal > target.quantity && currentTotal > previousTotal) {
                        errorMessage = `${target.name}: Overview quantity is ${target.quantity} pcs. You can enter only the remaining color quantity.`;
                    } else {
                        input.dataset.lastValidValue = enteredValue;
                    }
                }
            } else if (input.matches('[data-po-size-price]')) {
                if (!Number.isFinite(numericValue) || numericValue < 0) {
                    errorMessage = 'Enter a valid non-negative size price.';
                } else if (numericValue > poOverviewFobPrice) {
                    errorMessage = `Size price cannot exceed this style's Overview FOB value of ₹${poOverviewFobPrice.toFixed(2)}.`;
                } else {
                    input.dataset.lastValidValue = enteredValue;
                }
            }

            if (errorMessage) {
                input.value = previousValue;
                if (typeof window.showToast === 'function') window.showToast(errorMessage, 'error');
                return false;
            }
            return true;
        }

        async function getPOOverviewLimits(poId, supabase, companyId) {
            const { data: po, error: poError } = await supabase
                .from('purchase_orders')
                .select('style_order_id')
                .eq('id', poId)
                .eq('company_id', companyId)
                .single();
            if (poError) throw new Error(`Could not verify the PO's style order: ${poError.message}`);

            const { data: styleOrder, error: styleError } = await supabase
                .from('style_orders')
                .select('order_quantity, fob_price, exchange_rate, color')
                .eq('id', po.style_order_id)
                .eq('company_id', companyId)
                .single();
            if (styleError) throw new Error(`Could not load the Style Order Overview limits: ${styleError.message}`);
            return {
                styleOrderId: po.style_order_id,
                orderQuantity: Number(styleOrder.order_quantity || 0),
                overviewPrice: Number(styleOrder.fob_price || 0) * Number(styleOrder.exchange_rate || 88),
                overviewColor: String(styleOrder.color || '').trim()
            };
        }

        async function getStyleOrderColorTargets(styleOrderId, overviewLimits, supabase) {
            const data = [];
            const pageSize = 500;
            for (let offset = 0; ; offset += pageSize) {
                const { data: page, error } = await supabase
                    .from('color_variants')
                    .select('name, quantity')
                    .eq('style_order_id', styleOrderId)
                    .order('id', { ascending: true })
                    .range(offset, offset + pageSize - 1);
                if (error) throw new Error(`Could not load Overview color quantities: ${error.message}`);
                data.push(...(page || []));
                if (!page || page.length < pageSize) break;
            }
            const targets = new Map();
            data.forEach(variant => {
                const name = String(variant.name || '').trim();
                if (name) targets.set(name.toLocaleLowerCase(), {
                    name,
                    quantity: Number(variant.quantity || 0)
                });
            });
            if (!targets.size && overviewLimits.overviewColor) {
                targets.set(overviewLimits.overviewColor.toLocaleLowerCase(), {
                    name: overviewLimits.overviewColor,
                    quantity: overviewLimits.orderQuantity
                });
            }
            return targets;
        }

        async function getPersistedStyleColorQuantities(styleOrderId, supabase, companyId) {
            const purchaseOrders = [];
            const pageSize = 500;
            for (let offset = 0; ; offset += pageSize) {
                const { data, error } = await supabase
                    .from('purchase_orders')
                    .select('id')
                    .eq('style_order_id', styleOrderId)
                    .eq('company_id', companyId)
                    .order('id', { ascending: true })
                    .range(offset, offset + pageSize - 1);
                if (error) throw new Error(`Could not check existing PO color quantities: ${error.message}`);
                purchaseOrders.push(...(data || []));
                if (!data || data.length < pageSize) break;
            }

            const totals = new Map();
            const poIds = purchaseOrders.map(po => po.id);
            for (let batchStart = 0; batchStart < poIds.length; batchStart += 200) {
                const batch = poIds.slice(batchStart, batchStart + 200);
                for (let offset = 0; ; offset += pageSize) {
                    const { data, error } = await supabase
                        .from('po_delivery_schedules')
                        .select('color, total_quantity')
                        .eq('company_id', companyId)
                        .in('purchase_order_id', batch)
                        .order('id', { ascending: true })
                        .range(offset, offset + pageSize - 1);
                    if (error) throw new Error(`Could not check saved PO color quantities: ${error.message}`);
                    (data || []).forEach(schedule => {
                        const key = String(schedule.color || '').trim().toLocaleLowerCase();
                        if (key) totals.set(key, (totals.get(key) || 0) + Number(schedule.total_quantity || 0));
                    });
                    if (!data || data.length < pageSize) break;
                }
            }
            return totals;
        }

        async function syncLegacyPOColorQuantities(poId, companyId, schedules) {
            const byColor = new Map();
            schedules.forEach(schedule => {
                const color = String(schedule.color || '').trim();
                if (!color) return;
                if (!byColor.has(color)) byColor.set(color, {});
                const quantities = byColor.get(color);
                Object.entries(schedule.size_quantities || {}).forEach(([size, quantity]) => {
                    quantities[size] = (quantities[size] || 0) + Number(quantity || 0);
                });
            });

            const supabase = await window.ensureSupabaseClient();
            const { error: deleteError } = await supabase
                .from('po_color_quantities')
                .delete()
                .eq('po_id', poId)
                .eq('company_id', companyId);
            if (deleteError) throw new Error(`Could not refresh PO color totals: ${deleteError.message}`);

            const rows = [...byColor].map(([color, sizeQuantities]) => ({
                po_id: poId,
                color,
                size_quantities: sizeQuantities,
                total_quantity: Object.values(sizeQuantities).reduce((sum, quantity) => sum + quantity, 0),
                company_id: companyId
            }));
            if (rows.length) {
                const { error: insertError } = await supabase.from('po_color_quantities').insert(rows);
                if (insertError) throw new Error(`Could not refresh PO color totals: ${insertError.message}`);
            }
        }

        function renderPODeliveryScheduleRow(poId, schedule, sizes, index, colors) {
            const scheduleId = schedule.id;
            const colorOptions = ['<option value="">Select Overview color</option>'].concat(
                colors.map(color =>
                    `<option value="${escapeStyleOrderHtml(color)}"${color === schedule.color ? ' selected' : ''}>${escapeStyleOrderHtml(color)}</option>`
                )
            ).join('');
            const sizeInputs = Array.from({ length: 8 }, (_, sizeIndex) => {
                const size = sizes[sizeIndex];
                if (!size) return '<td></td>';
                const quantity = Number(schedule.size_quantities?.[size] || 0);
                return `<td style="padding:8px;text-align:center;"><input type="number" min="0" step="1" data-schedule-size="${escapeStyleOrderHtml(size)}" data-last-valid-value="${quantity}" value="${quantity}" aria-label="${escapeStyleOrderHtml(schedule.color || 'Delivery')} ${escapeStyleOrderHtml(size)} quantity" style="width:68px;padding:6px;border:1px solid #d1d5db;border-radius:4px;text-align:center;" onchange="savePODeliverySchedule('${poId}','${scheduleId}')"></td>`;
            }).join('');
            const total = Object.values(schedule.size_quantities || {}).reduce((sum, quantity) => sum + Number(quantity || 0), 0);
            return `<tr id="po-detail-${poId}-${index}" data-po-schedule-id="${scheduleId}" data-po-id="${poId}" style="background:#f9fafb;border-bottom:1px solid #e5e7eb;display:none;">
                <td style="padding:8px 10px;" colspan="2">
                    <select data-schedule-color aria-label="Delivery color from Style Order Overview" style="width:100%;padding:7px;border:1px solid #d1d5db;border-radius:4px;" onchange="savePODeliverySchedule('${poId}','${scheduleId}')">${colorOptions}</select>
                </td>
                <td style="padding:8px;"><input type="date" data-schedule-date value="${escapeStyleOrderHtml(schedule.delivery_date || '')}" aria-label="Delivery date" style="padding:6px;border:1px solid #d1d5db;border-radius:4px;" onchange="savePODeliverySchedule('${poId}','${scheduleId}')"></td>
                <td style="padding:8px;"><input type="text" data-schedule-location value="${escapeStyleOrderHtml(schedule.location || '')}" aria-label="Delivery location" placeholder="Location" style="width:130px;padding:6px;border:1px solid #d1d5db;border-radius:4px;" onchange="savePODeliverySchedule('${poId}','${scheduleId}')"></td>
                ${sizeInputs}
                <td data-schedule-total style="padding:8px;text-align:center;font-weight:600;">${total.toLocaleString()}</td>
                <td style="padding:8px;"><button type="button" onclick="deletePODeliverySchedule('${poId}','${scheduleId}')" title="Delete delivery row" style="border:0;background:transparent;color:#dc2626;cursor:pointer;"><i class="fas fa-trash"></i></button></td>
            </tr>`;
        }

        window.loadSizeGroupOptions = async function() {
            const sizeGroupSelect = document.getElementById('sizeGroupSelect');
            if (!sizeGroupSelect) return;

            try {
                if (!window.sizeGroupsApi) throw new Error('Size Groups service is unavailable.');
                selectedSizeGroupRecord = null;
                const groups = await window.sizeGroupsApi.list({ activeOnly: true });
                sizeGroupsById = Object.fromEntries(groups.map(group => [group.id, group]));
                sizeGroupSelect.replaceChildren(new Option('Select Size Group', ''));
                groups.forEach(group => sizeGroupSelect.add(new Option(group.name, group.id)));
                window.updateSizePreview();
            } catch (error) {
                sizeGroupsById = {};
                sizeGroupSelect.replaceChildren(new Option('Unable to load size groups', ''));
                const sizesPreview = document.getElementById('sizesPreview');
                if (sizesPreview) sizesPreview.textContent = error.message || 'Could not load size groups.';
                console.error('Error loading size groups for purchase orders:', error);
            }
        };

        window.updateSizePreview = function() {
            const sizeGroupSelect = document.getElementById('sizeGroupSelect');
            const sizesPreview = document.getElementById('sizesPreview');
            if (!sizeGroupSelect || !sizesPreview) return;
            const group = sizeGroupsById[sizeGroupSelect.value];
            if (selectedSizeGroupRecord && selectedSizeGroupRecord.id !== sizeGroupSelect.value) {
                selectedSizeGroupRecord = null;
            }
            
            if (group) {
                sizesPreview.textContent = (group.sizes || []).join(', ') || 'No sizes configured';
                sizesPreview.style.color = '#374151';
            } else {
                sizesPreview.textContent = 'Select a size group to preview sizes';
                sizesPreview.style.color = '#6b7280';
            }
        }

        window.confirmSizeGroup = function() {
            const sizeGroupSelect = document.getElementById('sizeGroupSelect');
            const selectedValue = sizeGroupSelect.value;
            
            if (!selectedValue) {
                selectedSizeGroupRecord = null;
                const sizesPreview = document.getElementById('sizesPreview');
                if (sizesPreview) {
                    sizesPreview.textContent = 'Select a size group before creating a purchase order.';
                    sizesPreview.style.color = '#b91c1c';
                }
                return;
            }
            selectedSizeGroupRecord = sizeGroupsById[selectedValue];
            if (!selectedSizeGroupRecord) {
                return;
            }
            const sizes = selectedSizeGroupRecord.sizes || [];
            if (!sizes.length) {
                selectedSizeGroupRecord = null;
                const sizesPreview = document.getElementById('sizesPreview');
                if (sizesPreview) {
                    sizesPreview.textContent = 'This Size Group has no sizes. Edit it in Masters > Size Groups first.';
                    sizesPreview.style.color = '#b91c1c';
                }
                return;
            }
            
            setPurchaseOrderSizeHeaders(sizes);
        }

        window.openAddSizeGroupModal = function() {
            if (typeof window.showSizeGroupsPage === 'function') {
                window.showSizeGroupsPage();
                if (typeof window.toggleAddSizeGroupForm === 'function') {
                    window.toggleAddSizeGroupForm();
                }
                return;
            }
            const sizesPreview = document.getElementById('sizesPreview');
            if (sizesPreview) {
                sizesPreview.textContent = 'Open Masters > Size Groups to manage size groups.';
                sizesPreview.style.color = '#b91c1c';
            }
        }

        window.toggleAddPOForm = function() {
            const addPOForm = document.getElementById('addPOForm');
            if (addPOForm) {
                addPOForm.style.display = addPOForm.style.display === 'none' ? 'block' : 'none';
            }
        }

        window.savePurchaseOrder = async function() {
            // Get form values by ID
            const poNumber = document.getElementById('poNumber').value;
            const fobDate = document.getElementById('fobDate').value;
            const exFactoryDate = document.getElementById('exFactoryDate').value;
            const inspectionDate = document.getElementById('inspectionDate').value;
            const location = document.getElementById('location').value;

            // Quantity can be entered before delivery dates are confirmed.
            if (!poNumber) {
                alert('Please fill in PO Number');
                return;
            }

            // Get current style order ID
            const currentStyleOrderId = window.currentStyleOrderId;
            if (!currentStyleOrderId) {
                alert('Please select a style order first');
                return;
            }

            // Get company ID
            const companyId = window.tenantContext.getCompanyId();

            if (!selectedSizeGroupRecord || !selectedSizeGroupRecord.sizes?.length) {
                const sizesPreview = document.getElementById('sizesPreview');
                if (sizesPreview) {
                    sizesPreview.textContent = 'Select and confirm a Size Group with at least one size before creating a PO.';
                    sizesPreview.style.color = '#b91c1c';
                }
                return;
            }
            const sizes = selectedSizeGroupRecord.sizes;

            try {
                const supabase = await window.ensureSupabaseClient();
                const requestedFobPrice = Number(document.getElementById('fobPrice').value) || 0;
                const { data: styleOrder, error: styleOrderError } = await supabase
                    .from('style_orders')
                    .select('fob_price')
                    .eq('id', currentStyleOrderId)
                    .eq('company_id', companyId)
                    .single();
                if (styleOrderError) throw new Error(`Could not check the Overview price: ${styleOrderError.message}`);
                const overviewPrice = Number(styleOrder.fob_price || 0);
                if (requestedFobPrice > overviewPrice) {
                    if (typeof window.showToast === 'function') {
                        window.showToast(`PO price ${requestedFobPrice} exceeds the Overview price ${overviewPrice}. Increase the price in Style Orders Overview first.`, 'error');
                    }
                    return;
                }
                // Insert PO into Supabase
                const { data: poData, error: poError } = await supabase
                    .from('purchase_orders')
                    .insert({
                        po_number: poNumber,
                        style_order_id: currentStyleOrderId,
                        fob_date: fobDate || null,
                        ex_factory_date: exFactoryDate || null,
                        inspection_date: inspectionDate || null,
                        location: location || null,
                        transport_mode: document.getElementById('transportMode').value || null,
                        fob_price: Number(document.getElementById('fobPrice').value) || null,
                        currency: document.getElementById('currency').value || null,
                        sale_type: document.getElementById('saleType').value || null,
                        exchange_rate: Number(document.getElementById('exchangeRate').value) || null,
                        size_group: selectedSizeGroupRecord.name,
                        size_group_id: selectedSizeGroupRecord.id,
                        size_group_sizes: sizes,
                        size_prices: Object.fromEntries(sizes.map(size => [size, 0])),
                        total_quantity: 0,
                        company_id: companyId
                    })
                    .select()
                    .single();

                if (poError) {
                    console.error('Error saving PO to Supabase:', poError);
                    alert('Error saving Purchase Order: ' + poError.message);
                    return;
                }

                const supabasePoId = poData.id;
                const colorVariants = getColorVariantsForPO();
                const initialColors = colorVariants.length ? colorVariants : [null];
                const initialSchedules = initialColors.map(color => ({
                    company_id: companyId,
                    purchase_order_id: supabasePoId,
                    color,
                    location: location || null,
                    delivery_date: exFactoryDate || null,
                    size_quantities: Object.fromEntries(sizes.map(size => [size, 0])),
                    total_quantity: 0
                }));
                const { data: savedSchedules, error: scheduleError } = await supabase
                    .from('po_delivery_schedules')
                    .insert(initialSchedules)
                    .select();
                if (scheduleError) {
                    throw new Error(`Purchase Order was created, but its delivery rows could not be saved: ${scheduleError.message}`);
                }
                await syncLegacyPOColorQuantities(supabasePoId, companyId, savedSchedules || []);

                const purchaseOrdersLoaded = await window.loadPurchaseOrdersFromSupabase();

                // Reset form and hide it
                document.getElementById('poNumber').value = '';
                document.getElementById('fobDate').value = '';
                document.getElementById('exFactoryDate').value = '';
                document.getElementById('inspectionDate').value = '';
                document.getElementById('location').value = '';
                toggleAddPOForm();

                if (!purchaseOrdersLoaded && typeof window.showToast === 'function') {
                    window.showToast('Purchase Order was saved, but the full list could not be refreshed. Reopen the POs & Del tab to retry.', 'error');
                } else if (typeof window.showToast === 'function') {
                    window.showToast('Purchase Order "' + poNumber + '" saved successfully.', 'success');
                }

            } catch (error) {
                console.error('Error in savePurchaseOrder:', error);
                alert('Error saving Purchase Order: ' + error.message);
            }
        }

        window.updatePurchaseOrderDate = async function(poId, field, value) {
            const dateFields = {
                fob_date: 'FOB date',
                ex_factory_date: 'Ex-factory date'
            };
            const fieldLabel = dateFields[field];
            if (!fieldLabel) {
                throw new Error('Unsupported purchase order date field.');
            }

            try {
                const companyId = window.tenantContext.getCompanyId();
                const supabase = await window.ensureSupabaseClient();
                const { error } = await supabase
                    .from('purchase_orders')
                    .update({ [field]: value || null })
                    .eq('id', poId)
                    .eq('company_id', companyId);

                if (error) throw error;
                if (typeof window.showToast === 'function') {
                    window.showToast(`${fieldLabel} saved.`, 'success');
                }
            } catch (error) {
                console.error(`Error updating purchase order ${fieldLabel.toLowerCase()}:`, error);
                if (typeof window.showToast === 'function') {
                    window.showToast(`Could not save ${fieldLabel.toLowerCase()}: ${error.message}`, 'error');
                }
                await window.loadPurchaseOrdersFromSupabase();
            }
        };

        window.updatePOTotal = async function(poId) {
            const companyId = window.tenantContext.getCompanyId();
            const supabase = await window.ensureSupabaseClient();
            const scheduleRows = document.querySelectorAll(`tr[data-po-id="${poId}"][data-po-schedule-id]`);
            const overviewLimits = await getPOOverviewLimits(poId, supabase, companyId);
            const colorTargets = await getStyleOrderColorTargets(overviewLimits.styleOrderId, overviewLimits, supabase);
            const persistedColorQuantities = await getPersistedStyleColorQuantities(
                overviewLimits.styleOrderId,
                supabase,
                companyId
            );
            const candidateColorQuantities = new Map();
            for (const row of scheduleRows) {
                const colorSelect = row.querySelector('[data-schedule-color]');
                if (!colorSelect?.value || ![...colorSelect.options].some(option => option.value === colorSelect.value)) {
                    throw new Error('Choose a color from the Style Order Overview before saving this delivery row.');
                }
                const colorKey = colorSelect.value.trim().toLocaleLowerCase();
                const { total } = getPODeliverySizeQuantities(row.querySelectorAll('[data-schedule-size]'));
                candidateColorQuantities.set(colorKey, (candidateColorQuantities.get(colorKey) || 0) + total);
            }
            const persistedCurrentPOQuantities = new Map();
            for (let offset = 0; ; offset += 500) {
                const { data: currentSchedules, error: currentSchedulesError } = await supabase
                    .from('po_delivery_schedules')
                    .select('color, total_quantity')
                    .eq('purchase_order_id', poId)
                    .eq('company_id', companyId)
                    .order('id', { ascending: true })
                    .range(offset, offset + 499);
                if (currentSchedulesError) throw new Error(`Could not verify this PO's saved quantities: ${currentSchedulesError.message}`);
                (currentSchedules || []).forEach(schedule => {
                    const key = String(schedule.color || '').trim().toLocaleLowerCase();
                    if (key) persistedCurrentPOQuantities.set(key, (persistedCurrentPOQuantities.get(key) || 0) + Number(schedule.total_quantity || 0));
                });
                if (!currentSchedules || currentSchedules.length < 500) break;
            }
            for (const [colorKey, candidateQuantity] of candidateColorQuantities) {
                const target = colorTargets.get(colorKey);
                if (!target) throw new Error(`Color "${colorKey}" is not listed in the Style Order Overview.`);
                const persistedTotal = persistedColorQuantities.get(colorKey) || 0;
                const persistedThisPO = persistedCurrentPOQuantities.get(colorKey) || 0;
                const proposedTotal = persistedTotal - persistedThisPO + candidateQuantity;
                if (proposedTotal > target.quantity && proposedTotal > persistedTotal) {
                    throw new Error(
                        `${target.name}: Overview order quantity is ${target.quantity} pcs; ` +
                        `this entry would make total PO quantity ${proposedTotal} pcs. ` +
                        `Reduce the quantity or increase the color quantity in the Style Order Overview.`
                    );
                }
            }

            for (const row of scheduleRows) {
                const { quantities, total } = getPODeliverySizeQuantities(row.querySelectorAll('[data-schedule-size]'));
                const schedule = {
                    id: row.dataset.poScheduleId,
                    purchase_order_id: poId,
                    company_id: companyId,
                    color: row.querySelector('[data-schedule-color]')?.value || null,
                    location: row.querySelector('[data-schedule-location]')?.value.trim() || null,
                    delivery_date: row.querySelector('[data-schedule-date]')?.value || null,
                    size_quantities: quantities,
                    total_quantity: total
                };
                const { error } = await supabase
                    .from('po_delivery_schedules')
                    .update({
                        color: schedule.color,
                        location: schedule.location,
                        delivery_date: schedule.delivery_date,
                        size_quantities: schedule.size_quantities,
                        total_quantity: schedule.total_quantity,
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', schedule.id)
                    .eq('purchase_order_id', poId)
                    .eq('company_id', companyId);
                if (error) throw new Error(`Could not save delivery row: ${error.message}`);
                row.querySelector('[data-schedule-total]').textContent = total.toLocaleString();
            }
            scheduleRows.forEach(row => delete row.dataset.poDirty);

            const { data: savedSchedules, error: schedulesError } = await supabase
                .from('po_delivery_schedules')
                .select('color, size_quantities, total_quantity')
                .eq('purchase_order_id', poId)
                .eq('company_id', companyId);
            if (schedulesError) throw new Error(`Could not refresh delivery totals: ${schedulesError.message}`);

            const sizeTotals = {};
            (savedSchedules || []).forEach(schedule => {
                Object.entries(schedule.size_quantities || {}).forEach(([size, quantity]) => {
                    sizeTotals[size] = (sizeTotals[size] || 0) + Number(quantity || 0);
                });
            });
            const grandTotal = Object.values(sizeTotals).reduce((sum, quantity) => sum + quantity, 0);
            const { error: poUpdateError } = await supabase
                .from('purchase_orders')
                .update({ total_quantity: grandTotal })
                .eq('id', poId)
                .eq('company_id', companyId);
            if (poUpdateError) throw new Error(`Could not save PO total: ${poUpdateError.message}`);

            const colorTotals = new Map();
            (savedSchedules || []).forEach(schedule => {
                const color = String(schedule.color || '').trim();
                if (!color) return;
                if (!colorTotals.has(color)) colorTotals.set(color, {});
                const totals = colorTotals.get(color);
                Object.entries(schedule.size_quantities || {}).forEach(([size, quantity]) => {
                    totals[size] = (totals[size] || 0) + Number(quantity || 0);
                });
            });
            const { error: deleteLegacyError } = await supabase
                .from('po_color_quantities')
                .delete()
                .eq('po_id', poId)
                .eq('company_id', companyId);
            if (deleteLegacyError) throw new Error(`Could not update compatibility color totals: ${deleteLegacyError.message}`);
            const legacyRows = [...colorTotals].map(([color, quantities]) => ({
                po_id: poId,
                color,
                size_quantities: quantities,
                total_quantity: Object.values(quantities).reduce((sum, quantity) => sum + quantity, 0),
                company_id: companyId
            }));
            if (legacyRows.length) {
                const { error: insertLegacyError } = await supabase.from('po_color_quantities').insert(legacyRows);
                if (insertLegacyError) throw new Error(`Could not update compatibility color totals: ${insertLegacyError.message}`);
            }

            renderPOMainSummary(poId, sizeTotals);
            const totalCell = document.getElementById('po-grand-total-' + poId);
            if (totalCell) totalCell.textContent = grandTotal.toLocaleString();
            const summaryRow = document.getElementById('po-summary-' + poId);
            summaryRow?.querySelectorAll('[id^="po-size-total-' + poId + '-"]').forEach((cell, index) => {
                const size = cell.dataset.size;
                cell.textContent = Number(sizeTotals[size] || 0).toLocaleString();
            });
            const percentCells = document.querySelectorAll(`#po-percent-${poId} td span`);
            percentCells.forEach((cell, index) => {
                if (index === 8) {
                    cell.textContent = grandTotal ? '100.0%' : '0.0%';
                    return;
                }
                const size = summaryRow?.querySelectorAll('[id^="po-size-total-' + poId + '-"]')[index]?.dataset.size;
                const sizeTotal = size ? Number(sizeTotals[size] || 0) : 0;
                cell.textContent = grandTotal ? `${((sizeTotal / grandTotal) * 100).toFixed(1)}%` : '0.0%';
            });
            renderPOOverviewCornerSummary();
            if (typeof window.showToast === 'function') window.showToast('Delivery quantities saved.', 'success');
        };

        window.savePODeliverySchedule = async function(poId, scheduleId) {
            const row = document.querySelector(`tr[data-po-schedule-id="${scheduleId}"][data-po-id="${poId}"]`);
            if (!row) return;
            const previousSave = poDeliverySavePromises.get(poId);
            const savePromise = (previousSave || Promise.resolve())
                .catch(() => {})
                .then(() => window.updatePOTotal(poId));
            poDeliverySavePromises.set(poId, savePromise);
            try {
                await savePromise;
            } catch (error) {
                console.error('Could not save PO delivery row:', error);
                if (typeof window.showToast === 'function') window.showToast(error.message || 'Could not save delivery row.', 'error');
            } finally {
                if (poDeliverySavePromises.get(poId) === savePromise) poDeliverySavePromises.delete(poId);
            }
        };

        window.addPODeliverySchedule = async function(poId) {
            try {
                const companyId = window.tenantContext.getCompanyId();
                const supabase = await window.ensureSupabaseClient();
                const { data: po, error: poError } = await supabase
                    .from('purchase_orders')
                    .select('id, ex_factory_date, location, size_group_sizes')
                    .eq('id', poId)
                    .eq('company_id', companyId)
                    .single();
                if (poError) throw poError;
                const sizes = Array.isArray(po.size_group_sizes) ? po.size_group_sizes : [];
                const colors = window.getColorVariantsForPO();
                const { error: insertError } = await supabase.from('po_delivery_schedules').insert({
                    company_id: companyId,
                    purchase_order_id: poId,
                    color: colors[0] || null,
                    location: po.location || null,
                    delivery_date: po.ex_factory_date || null,
                    size_quantities: Object.fromEntries(sizes.map(size => [size, 0])),
                    total_quantity: 0
                });
                if (insertError) throw insertError;
                const { data: schedules, error: schedulesError } = await supabase
                    .from('po_delivery_schedules')
                    .select('color, size_quantities, total_quantity')
                    .eq('purchase_order_id', poId)
                    .eq('company_id', companyId);
                if (schedulesError) throw schedulesError;
                await syncLegacyPOColorQuantities(poId, companyId, schedules || []);
                await window.loadPurchaseOrdersFromSupabase();
                window.togglePoRow(poId, true);
            } catch (error) {
                console.error('Could not add PO delivery row:', error);
                if (typeof window.showToast === 'function') window.showToast(error.message || 'Could not add delivery row.', 'error');
            }
        };

        window.deletePODeliverySchedule = async function(poId, scheduleId) {
            if (!window.confirm('Delete this delivery row and its size quantities?')) return;
            try {
                const companyId = window.tenantContext.getCompanyId();
                const supabase = await window.ensureSupabaseClient();
                const { error } = await supabase
                    .from('po_delivery_schedules')
                    .delete()
                    .eq('id', scheduleId)
                    .eq('purchase_order_id', poId)
                    .eq('company_id', companyId);
                if (error) throw error;
                await window.loadPurchaseOrdersFromSupabase();
                await window.updatePOTotal(poId);
            } catch (error) {
                console.error('Could not delete PO delivery row:', error);
                if (typeof window.showToast === 'function') window.showToast(error.message || 'Could not delete delivery row.', 'error');
            }
        };

        window.savePOSizePrices = async function(poId) {
            try {
                const companyId = window.tenantContext.getCompanyId();
                const supabase = await window.ensureSupabaseClient();
                const overviewLimits = await getPOOverviewLimits(poId, supabase, companyId);
                const prices = {};
                document.querySelectorAll(`[data-po-size-price="${poId}"]`).forEach(input => {
                    const value = input.value.trim();
                    if (value === '') return;
                    const price = Number(value);
                    if (!Number.isFinite(price) || price < 0) {
                        throw new Error(`Enter a valid non-negative price for size ${input.dataset.size}.`);
                    }
                    if (price > overviewLimits.overviewPrice) {
                        throw new Error(
                            `${input.dataset.size} price ${price} exceeds the Style Order Overview price ` +
                            `₹${overviewLimits.overviewPrice.toFixed(2)}. Increase the price in Style Orders Overview first.`
                        );
                    }
                    prices[input.dataset.size] = price;
                });
                const { error } = await supabase
                    .from('purchase_orders')
                    .update({ size_prices: prices })
                    .eq('id', poId)
                    .eq('company_id', companyId);
                if (error) throw error;
                const sizeTotals = {};
                document.querySelectorAll(`[data-po-size-total="${poId}"]`).forEach(cell => {
                    sizeTotals[cell.dataset.size] = Number(cell.dataset.quantity || 0);
                });
                renderPOMainSummary(poId, sizeTotals);
                renderPOOverviewCornerSummary();
                if (typeof window.showToast === 'function') window.showToast('Size-wise prices saved.', 'success');
            } catch (error) {
                console.error('Could not save PO size prices:', error);
                if (typeof window.showToast === 'function') window.showToast(error.message || 'Could not save size-wise prices.', 'error');
            }
        };

        window.loadPurchaseOrdersFromSupabase = async function() {
            const tableBody = document.getElementById('purchaseOrdersTableBody');
            if (!tableBody) return false;
            const showTableMessage = (message, color) => {
                tableBody.replaceChildren();
                const row = tableBody.insertRow();
                const cell = row.insertCell();
                cell.colSpan = 14;
                cell.style.cssText = `padding: 20px; text-align: center; color: ${color};`;
                cell.textContent = message;
            };

            try {
                const currentStyleOrderId = window.currentStyleOrderId;
                if (!currentStyleOrderId) {
                    poOverviewColorNames = [];
                    const summaryPanel = document.getElementById('po-overview-corner-summary');
                    if (summaryPanel) summaryPanel.style.display = 'none';
                    showTableMessage('Open a style order to view its purchase orders.', '#64748b');
                    return false;
                }

                poOverviewColorNames = [];
                const companyId = window.tenantContext.getCompanyId();
                const supabase = await window.ensureSupabaseClient();
                showTableMessage('Loading purchase orders...', '#64748b');

                const pos = [];
                const pageSize = 500;
                for (let offset = 0; ; offset += pageSize) {
                    const { data, error: poError } = await supabase
                        .from('purchase_orders')
                        .select('*')
                        .eq('style_order_id', currentStyleOrderId)
                        .eq('company_id', companyId)
                        .order('created_at', { ascending: false })
                        .range(offset, offset + pageSize - 1);

                    if (poError) {
                        throw new Error(`Could not load purchase orders: ${poError.message}`);
                    }
                    pos.push(...(data || []));
                    if (!data || data.length < pageSize) break;
                }

                tableBody.replaceChildren();
                const availableGroups = await window.sizeGroupsApi.list();
                const styleColors = [];
                for (let offset = 0; ; offset += pageSize) {
                    const { data, error: styleColorsError } = await supabase
                        .from('color_variants')
                        .select('name, quantity')
                        .eq('style_order_id', currentStyleOrderId)
                        .order('id', { ascending: true })
                        .range(offset, offset + pageSize - 1);
                    if (styleColorsError) {
                        throw new Error(`Could not load style colors for purchase orders: ${styleColorsError.message}`);
                    }
                    styleColors.push(...(data || []));
                    if (!data || data.length < pageSize) break;
                }
                const { data: styleOverview, error: styleOverviewError } = await supabase
                    .from('style_orders')
                    .select('color, order_quantity, fob_price, exchange_rate')
                    .eq('id', currentStyleOrderId)
                    .eq('company_id', companyId)
                    .single();
                if (styleOverviewError) {
                    throw new Error(`Could not load Overview colors for purchase orders: ${styleOverviewError.message}`);
                }
                const overviewExchangeRate = Number(styleOverview.exchange_rate || 88);
                poOverviewFobPriceINR = Number(styleOverview.fob_price || 0) * overviewExchangeRate;
                poOverviewFobPrice = poOverviewFobPriceINR;
                poOverviewColorNames = [...new Set(styleColors
                    .map(variant => String(variant.name || '').trim())
                    .filter(Boolean))];
                if (!poOverviewColorNames.length && styleOverview?.color) {
                    poOverviewColorNames = [String(styleOverview.color).trim()];
                }
                poOverviewColorTargets = new Map();
                styleColors.forEach(variant => {
                    const name = String(variant.name || '').trim();
                    if (name) poOverviewColorTargets.set(name.toLocaleLowerCase(), {
                        name,
                        quantity: Number(variant.quantity || 0)
                    });
                });
                if (!poOverviewColorTargets.size && styleOverview?.color) {
                    const name = String(styleOverview.color).trim();
                    poOverviewColorTargets.set(name.toLocaleLowerCase(), {
                        name,
                        quantity: Number(styleOverview.order_quantity || 0)
                    });
                }
                poOverviewCurrencies = new Map(pos.map(po => [po.id, po.currency || '—']));
                ensurePOOverviewCornerSummary();
                if (!pos.length) {
                    showTableMessage('No purchase orders have been added for this style yet.', '#64748b');
                    renderPOOverviewCornerSummary();
                    return true;
                }
                const scheduleRows = [];
                for (let offset = 0; ; offset += pageSize) {
                    const { data, error } = await supabase
                        .from('po_delivery_schedules')
                        .select('*')
                        .eq('company_id', companyId)
                        .in('purchase_order_id', pos.map(po => po.id))
                        .order('delivery_date', { ascending: true })
                        .order('id', { ascending: true })
                        .range(offset, offset + pageSize - 1);
                    if (error) throw new Error(`Could not load PO delivery schedules: ${error.message}`);
                    scheduleRows.push(...(data || []));
                    if (!data || data.length < pageSize) break;
                }
                const schedulesByPO = new Map();
                scheduleRows.forEach(schedule => {
                    if (!schedulesByPO.has(schedule.purchase_order_id)) schedulesByPO.set(schedule.purchase_order_id, []);
                    schedulesByPO.get(schedule.purchase_order_id).push(schedule);
                });
                const groupsById = Object.fromEntries(availableGroups.map(group => [group.id, group]));
                const firstPO = pos[0];
                const firstPOGroup = firstPO.size_group_id ? groupsById[firstPO.size_group_id] : null;
                const firstPOSizes = Array.isArray(firstPO.size_group_sizes) && firstPO.size_group_sizes.length
                    ? firstPO.size_group_sizes
                    : (firstPOGroup?.sizes || []);
                setPurchaseOrderSizeHeaders(firstPOSizes);

                for (const po of pos) {
                    const savedSizes = Array.isArray(po.size_group_sizes) ? po.size_group_sizes : [];
                    const linkedGroup = po.size_group_id ? groupsById[po.size_group_id] : null;
                    const sizes = savedSizes.length
                        ? savedSizes
                        : (linkedGroup?.sizes || []);
                    const schedules = schedulesByPO.get(po.id) || [];
                    const colors = poOverviewColorNames;
                    const sizeTotals = {};
                    sizes.forEach(size => {
                        sizeTotals[size] = 0;
                    });
                    schedules.forEach(schedule => {
                        Object.entries(schedule.size_quantities || {}).forEach(([size, quantity]) => {
                            if (sizeTotals[size] !== undefined) sizeTotals[size] += Number(quantity || 0);
                        });
                    });
                    const displayedTotal = Object.values(sizeTotals).reduce((total, quantity) => total + quantity, 0);
                    const displayPoId = po.id;
                    let sizeColumnsHtml = '';
                    for (let i = 0; i < 8; i++) {
                        const size = sizes[i];
                        sizeColumnsHtml += `<td data-po-size-total="${displayPoId}" data-size="${escapeStyleOrderHtml(size || '')}" style="padding:12px 8px;font-size:14px;color:#374151;text-align:center;">${Number(size ? sizeTotals[size] || 0 : 0).toLocaleString()}</td>`;
                    }

                    const newRow = document.createElement('tr');
                    newRow.style.cssText = 'border-bottom: 1px solid #f3f4f6;';
                    newRow.setAttribute('data-supabase-po-id', po.id);
                    newRow.dataset.poCurrency = po.currency || '';
                    newRow.innerHTML = `<td style="padding:12px 8px;font-size:14px;color:#374151;"><strong>${escapeStyleOrderHtml(po.po_number)}</strong></td>
                        <td style="padding:8px;"><input type="date" aria-label="FOB date for PO ${escapeStyleOrderHtml(po.po_number)}" value="${escapeStyleOrderHtml(po.fob_date || '')}" onchange="updatePurchaseOrderDate('${po.id}','fob_date',this.value)" style="padding:6px;border:1px solid #d1d5db;border-radius:4px;font-size:13px;"></td>
                        <td style="padding:12px 8px;">${schedules.length} delivery row${schedules.length === 1 ? '' : 's'}</td>
                        <td style="padding:12px 8px;">${escapeStyleOrderHtml(po.currency || '')} · ${sizes.length} sizes</td>
                        ${sizeColumnsHtml}
                        <td id="po-main-total-${displayPoId}" style="padding:12px 8px;font-size:14px;font-weight:600;color:#1f2937;text-align:center;">${displayedTotal.toLocaleString()}</td>
                        <td style="padding:8px;"><div style="display:flex;align-items:center;gap:8px;justify-content:flex-end;">
                            <button type="button" onclick="addPODeliverySchedule('${displayPoId}')" title="Add another delivery row, including the same color at a different location/date" style="border:0;background:transparent;color:#059669;cursor:pointer;"><i class="fas fa-plus-circle"></i></button>
                            <button type="button" onclick="togglePoRow('${displayPoId}')" style="background:none;border:0;cursor:pointer;padding:4px;"><i id="chevron-${displayPoId}" class="fas fa-chevron-down" style="color:#6b7280;"></i></button>
                        </div></td>`;

                    tableBody.appendChild(newRow);

                    schedules.forEach((schedule, index) => {
                        tableBody.insertAdjacentHTML('beforeend',
                            renderPODeliveryScheduleRow(displayPoId, schedule, sizes, index, colors));
                    });

                    const priceRow = document.createElement('tr');
                    priceRow.id = 'po-prices-' + displayPoId;
                    priceRow.dataset.poId = displayPoId;
                    priceRow.style.cssText = 'background:#eff6ff;display:none;';
                    let priceInputs = '';
                    for (let i = 0; i < 8; i++) {
                        const size = sizes[i];
                        priceInputs += size
                            ? `<td style="padding:8px;text-align:center;"><label style="display:block;font-size:10px;color:#64748b;">${escapeStyleOrderHtml(size)}</label><input type="number" min="0" max="${poOverviewFobPrice}" step="0.01" data-po-size-price="${displayPoId}" data-size="${escapeStyleOrderHtml(size)}" data-last-valid-value="${escapeStyleOrderHtml(po.size_prices?.[size] ?? '')}" value="${escapeStyleOrderHtml(po.size_prices?.[size] ?? '')}" aria-label="${escapeStyleOrderHtml(size)} unit price" style="width:72px;padding:6px;border:1px solid #bfdbfe;border-radius:4px;text-align:right;" onchange="savePOSizePrices('${displayPoId}')"></td>`
                            : '<td></td>';
                    }
                    priceRow.innerHTML = `<td colspan="4" style="padding:10px 12px;font-weight:600;color:#1e3a8a;">Price per size (${escapeStyleOrderHtml(po.currency || 'currency')})</td>${priceInputs}<td colspan="2" style="padding:8px;color:#64748b;font-size:12px;">One price per size for this PO</td>`;
                    tableBody.appendChild(priceRow);
                    renderPOMainSummary(displayPoId, sizeTotals);

                    const summaryRow = document.createElement('tr');
                    summaryRow.id = 'po-summary-' + displayPoId;
                    summaryRow.dataset.poId = displayPoId;
                    summaryRow.style.cssText = 'background:#e5e7eb;border-bottom:2px solid #d1d5db;font-weight:600;display:none;';
                    let sizeTotalsHtml = '';
                    for (let i = 0; i < 8; i++) {
                        const size = sizes[i];
                        sizeTotalsHtml += `<td id="po-size-total-${displayPoId}-${i}" data-size="${escapeStyleOrderHtml(size || '')}" style="padding:8px;font-size:13px;font-weight:600;color:#1f2937;text-align:center;">${size ? Number(sizeTotals[size] || 0).toLocaleString() : ''}</td>`;
                    }
                    summaryRow.innerHTML = `<td colspan="4" style="padding:8px 12px;">Delivery totals</td>${sizeTotalsHtml}<td id="po-grand-total-${displayPoId}" style="padding:8px;font-size:14px;font-weight:600;text-align:center;">${displayedTotal.toLocaleString()}</td><td></td>`;
                    tableBody.appendChild(summaryRow);
                    tableBody.insertAdjacentHTML('beforeend', buildPOSizePercentageRow(displayPoId, sizes, sizeTotals, displayedTotal));
                }

                renderPOOverviewCornerSummary();
                console.log('Loaded', pos.length, 'POs from Supabase');
                return true;

            } catch (error) {
                console.error('Error in loadPurchaseOrdersFromSupabase:', error);
                const summaryPanel = document.getElementById('po-overview-corner-summary');
                if (summaryPanel) summaryPanel.style.display = 'none';
                showTableMessage(error.message || 'Could not load purchase orders.', '#b91c1c');
                return false;
            }
        }

        window.getColorVariantsForPO = function() {
            return [...poOverviewColorNames];
        }

        window.addShippingInvoice = function() {
            alert('Open Add Shipping Invoice Modal');
            // Add logic to open shipping invoice creation modal
        }

        window.refreshDeliveryTracking = function() {
            alert('Delivery tracking refreshed');
            // Add logic to refresh delivery tracking data
        }

        // Expand/Collapse functionality for PO table rows
        window.togglePoRow = async function(poId, forceOpen = false) {
            const saveWasPending = poDeliverySavePromises.has(poId);
            if (saveWasPending) {
                await poDeliverySavePromises.get(poId).catch(() => {});
            } else {
                const dirtyRows = [...document.querySelectorAll(`tr[data-po-id="${poId}"][data-po-schedule-id][data-po-dirty="true"]`)];
                for (const row of dirtyRows) {
                    await window.savePODeliverySchedule(poId, row.dataset.poScheduleId);
                }
            }
            const pendingSave = poDeliverySavePromises.get(poId);
            if (pendingSave) await pendingSave.catch(() => {});
            const chevron = document.getElementById('chevron-' + poId);
            const detailRows = document.querySelectorAll(`[data-po-id="${poId}"][data-po-schedule-id]`);
            const priceRow = document.getElementById('po-prices-' + poId);
            const summaryRow = document.getElementById('po-summary-' + poId);
            const percentRow = document.getElementById('po-percent-' + poId);
            const isExpanded = forceOpen || (detailRows.length
                ? [...detailRows].some(row => row.style.display === 'none')
                : priceRow?.style.display === 'none');
            [...detailRows, priceRow, summaryRow, percentRow].filter(Boolean).forEach(row => {
                row.style.display = isExpanded ? 'table-row' : 'none';
            });
            if (isExpanded) {
                if (chevron) chevron.className = 'fas fa-chevron-up';
            } else {
                if (chevron) chevron.className = 'fas fa-chevron-down';
            }
        };

        // Load More Changes functionality
        window.loadMoreChanges = function() {
            console.log('Loading more changes...');
            alert('Loading more changes... This would fetch additional change history records from the database.');
            
            // You can add more logic here to fetch and append more change records
            // For example: fetchMoreChanges() or appendMoreChangesToTable()
        };

        // Add event listener for size group select
        document.addEventListener('DOMContentLoaded', function() {
            const sizeGroupSelect = document.getElementById('sizeGroupSelect');
            if (sizeGroupSelect) {
                sizeGroupSelect.addEventListener('change', updateSizePreview);
            }
        });
    