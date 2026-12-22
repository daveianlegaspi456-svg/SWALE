// Swale: page logic (listings, offers, messages, admin). Needs js/supabase-client.js first.
        let currentUser = null;
        let currentSelectedItem = null;
        let listings = [];
        let watchlistIds = new Set();
        const accounts = {
            'student@carsu.edu.ph': { role: 'user' },
            'admin@carsu.edu.ph': { role: 'admin' }
        };
        const chats = {};
        let offers = [];
        let reports = [];
        let editingId = null, reportId = null, editingDbId = null, reportDbId = null;

        let userId = null;

        async function signIn() {
            const { error } = await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { hd: 'carsu.edu.ph', prompt: 'select_account' } } });
            if (error) showAuthError(error.message);
        }

        function showAuthError(text) {
            const box = document.getElementById('authAlert');
            box.textContent = text;
            box.style.display = 'block';
        }

        async function enterApp(user) {
            const { data: profile, error } = await db.from('profiles').select('role, verification_status').eq('id', user.id).maybeSingle();
            if (error) return showAuthError(error.message);
            document.getElementById('loginBtn').style.display = profile ? '' : 'none';
            document.getElementById('profileForm').style.display = profile ? 'none' : 'block';
            if (!profile) { userId = user.id; return; }
            if (profile.verification_status === 'suspended') return showAuthError('This account is suspended.');
            userId = user.id;
            currentUser = user.email.toLowerCase();
            accounts[currentUser] = { role: profile.role === 'student' ? 'user' : 'admin' };
            document.getElementById('authAlert').style.display = 'none';
            document.getElementById('displayUserEmail').textContent = currentUser;
            document.getElementById('adminTabBtn').style.display = profile.role === 'student' ? 'none' : '';
            document.getElementById('authScreen').classList.remove('active');
            document.getElementById('appScreen').classList.add('active');
            // Reopen the tab named in the address (#messages, #profile, ...) after a refresh
            let tab = location.hash.slice(1);
            if (!['feed', 'history', 'messages', 'profile', 'admin'].includes(tab) || (tab === 'admin' && profile.role === 'student')) tab = 'feed';
            switchAppTab(tab, document.querySelector(`[onclick^="switchAppTab('${tab}'"]`));
            loadProfile();
            await loadListings();
            if (tab === 'admin') renderAdmin(); // report titles need the listings loaded
        }

        async function saveProfile(event) {
            event.preventDefault();
            const value = id => document.getElementById(id).value.trim();
            const { error } = await db.rpc('complete_profile', { p_full_name: value('pName'), p_student_id: value('pSid'), p_college: value('pCollege'), p_program: value('pProgram'), p_year_level: Number(value('pYear')) });
            if (error) return showAuthError(error.message);
            const { data } = await db.auth.getUser();
            enterApp(data.user);
        }

        async function logout() {
            showToast('Logging out…');
            try {
                // 'local' ends the session on this device only; don't wait forever on a slow connection
                await Promise.race([db.auth.signOut({ scope: 'local' }), new Promise(done => setTimeout(done, 3000))]);
            } finally {
                // make sure the saved session is gone even if the request failed
                try { Object.keys(localStorage).filter(k => k.startsWith('sb-hzhwzpwfsgrfkoihdkhe-auth-token')).forEach(k => localStorage.removeItem(k)); } catch {}
                location.replace(location.origin + location.pathname);
            }
        }

        const TYPES = { cash: ['cash', 'Cash Only'], swap: ['swap', 'Swap / Trade'], cash_or_swap: ['cash+swap', 'Cash or Trade'] };
        const titleCase = text => text.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

        async function refreshFeed() {
            const button = document.getElementById('refreshBtn');
            if (button.disabled) return;
            button.disabled = true;
            button.classList.add('spinning');
            try { await loadListings(); showToast('Listings refreshed.'); }
            finally { button.disabled = false; button.classList.remove('spinning'); }
        }

        let lastLoad = Date.now();

        async function loadListings() {
            lastLoad = Date.now();
            const { data, error } = await db.from('listings').select('*, listing_images(id, storage_path, position)').order('created_at', { ascending: false });
            if (error) return showToast(error.message);
            listings = data.map((row, i) => {
                const mine = row.seller_id === userId;
                const category = titleCase(row.category);
                return { id: i + 1, sellerId: row.seller_id, dbId: row.id, title: row.title, description: row.description, category, condition: titleCase(row.condition),
                    price: row.price === null ? (row.trade_terms || 'Trade') : '₱' + row.price, type: TYPES[row.transaction_type][0], type_label: TYPES[row.transaction_type][1],
                    location: row.meetup_location, status: titleCase(row.status), owner: mine ? currentUser : row.seller_id, seller: mine ? currentUser.split('@')[0] : 'CSU user',
                    verified: true, date: new Date(row.created_at).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' }), emoji: getCategoryEmoji(category) };
            });
            const paths = data.flatMap(row => row.listing_images.map(p => p.storage_path));
            const [marksResult, linksResult, sellers] = await Promise.all([
                db.from('bookmarks').select('listing_id').eq('user_id', userId),
                paths.length ? db.storage.from(BUCKET).createSignedUrls(paths, 3600) : { data: [] },
                fetchNames(data.map(row => row.seller_id))
            ]);
            if (marksResult.error) showToast('Could not load watchlist: ' + marksResult.error.message);
            if (linksResult.error) showToast(linksResult.error.message);
            const saved = new Set((marksResult.data || []).map(m => m.listing_id));
            watchlistIds = new Set(listings.filter(i => saved.has(i.dbId)).map(i => i.id));
            const urls = Object.fromEntries((linksResult.data || []).map(l => [l.path, l.signedUrl]));
            listings.forEach((item, i) => {
                const photos = data[i].listing_images.sort((a, b) => a.position - b.position);
                item.images = photos;
                item.photos = photos.map(p => urls[p.storage_path]).filter(Boolean);
                item.photo = item.photos[0];
                if (item.owner !== currentUser) item.seller = sellers[data[i].seller_id] || item.seller;
            });
            applyFilters();
            loadDeals();
        }

        const BUCKET = 'listing-images';

        // Phone photos are several MB; scale them to 1280px so the feed loads fast
        async function shrinkPhoto(file) {
            try {
                const image = await createImageBitmap(file);
                const scale = Math.min(1, 1280 / Math.max(image.width, image.height));
                const canvas = document.createElement('canvas');
                canvas.width = Math.round(image.width * scale);
                canvas.height = Math.round(image.height * scale);
                canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
                const blob = await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.82));
                return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file;
            } catch (e) { return file; }
        }

        // New photos replace the old ones; old ones are removed only after all uploads succeed
        async function savePhotos(listingId, files, old) {
            const rows = [];
            for (const [position, original] of files.entries()) {
                const file = await shrinkPhoto(original);
                const ext = 'jpg';
                const path = `${userId}/${crypto.randomUUID()}.${ext}`;
                const { error } = await db.storage.from(BUCKET).upload(path, file, { contentType: file.type });
                if (error) { await db.storage.from(BUCKET).remove(rows.map(r => r.storage_path)); return error; }
                rows.push({ listing_id: listingId, storage_path: path, position });
            }
            const { error } = await db.from('listing_images').insert(rows);
            if (error) { await db.storage.from(BUCKET).remove(rows.map(r => r.storage_path)); return error; }
            if (old.length) {
                await db.from('listing_images').delete().in('id', old.map(p => p.id));
                await db.storage.from(BUCKET).remove(old.map(p => p.storage_path));
            }
        }

        let currentCategory = 'All';

        function switchAppTab(tabName, btn) {
            history.replaceState(null, '', '#' + tabName);
            document.querySelectorAll('.app-tab-content').forEach(el => el.style.display = 'none');
            document.querySelectorAll('.nav-tab-btn').forEach(b => b.classList.remove('active'));

            if (tabName === 'feed') document.getElementById('tabFeed').style.display = 'block';
            if (tabName === 'admin') { document.getElementById('tabAdmin').style.display = 'block'; renderAdmin(); }
            if (tabName === 'history') { document.getElementById('tabHistory').style.display = 'block'; renderHistory(); renderInbox(); loadDeals(); }
            if (tabName === 'messages') { document.getElementById('tabMessages').style.display = 'block'; loadChats(); }
            if (tabName === 'profile') { document.getElementById('tabProfile').style.display = 'block'; loadProfile(); }
            btn.classList.add('active');
            if (btn.scrollIntoView) btn.scrollIntoView({ inline: 'nearest', block: 'nearest' });
        }

        function getCategoryEmoji(cat) {
            if (cat === 'Textbooks') return '📚';
            if (cat === 'Uniforms') return '👔';
            if (cat === 'Technology') return '💻';
            if (cat === 'Dorm') return '🛋️';
            if (cat === 'Supplies') return '✏️';
            return '📦';
        }

        function renderListings(items) {
            const feed = document.getElementById('ledgerFeed');
            const emptyState = document.getElementById('emptyState');

            document.getElementById('count-all').textContent = listings.filter(onFeed).length;
            document.getElementById('count-watchlist').textContent = watchlistIds.size;
            document.getElementById('count-textbooks').textContent = listings.filter(onFeed).filter(i => i.category === 'Textbooks').length;
            document.getElementById('count-uniforms').textContent = listings.filter(onFeed).filter(i => i.category === 'Uniforms').length;
            document.getElementById('count-technology').textContent = listings.filter(onFeed).filter(i => i.category === 'Technology').length;
            document.getElementById('count-dorm').textContent = listings.filter(onFeed).filter(i => i.category === 'Dorm').length;
            document.getElementById('count-supplies').textContent = listings.filter(onFeed).filter(i => i.category === 'Supplies').length;

            if (items.length === 0) {
                feed.innerHTML = '';
                emptyState.style.display = 'block';
                return;
            }

            emptyState.style.display = 'none';
            feed.innerHTML = items.map(item => {
                const isSaved = watchlistIds.has(item.id);
                let statusClass = 'status-available';
                if (item.status === 'Pending') statusClass = 'status-pending';
                if (item.status === 'Completed') statusClass = 'status-completed';
                if (['Suspended', 'Rejected', 'Archived'].includes(item.status)) statusClass = 'status-removed';
                const emoji = item.emoji || getCategoryEmoji(item.category);

                return `
                    <div class="ledger-row" style="cursor:pointer" onclick="if (!event.target.closest('button, select')) openView(${item.id})">
                        ${item.photo ? `<img class="item-thumb" src="${item.photo}" alt="" loading="lazy" decoding="async">` : `<div class="item-thumb">${emoji}</div>`}
                        <div class="item-main">
                            <div class="item-meta-top">
                                <span class="item-category-tag">${escapeHtml(catName(item.category))}</span>
                                <span class="item-condition">${escapeHtml(item.condition || 'Good')}</span>
                                <span class="item-status ${statusClass}">${escapeHtml(item.status || 'Available')}</span>
                            </div>
                            <button class="item-title" style="background:none;border:none;text-align:left;cursor:pointer;" onclick="openView(${item.id})">${escapeHtml(item.title)}</button>
                            <div style="font-size:13px;">${escapeHtml(item.description)}</div>
                            <div class="item-details">
                                <span class="item-location">📍 ${escapeHtml(item.location)}</span>
                                <span class="item-seller">👤 ${escapeHtml(item.seller)} ${item.verified ? '✓' : ''}</span>
                                <span class="item-date">📅 ${escapeHtml(item.date || 'Today')}</span>
                            </div>
                        </div>
                        <div class="item-pricing">
                            <div class="item-price">${escapeHtml(item.price)}</div>
                            <div class="item-type">${escapeHtml(item.type_label || item.type)}</div>
                        </div>
                        <div class="item-actions">
                            <button class="bookmark-btn ${isSaved ? 'saved' : ''}" onclick="toggleBookmark(${item.id})">${isSaved ? '♥' : '♡'}</button>
                            ${item.owner === currentUser ? `
                                ${['Available', 'Pending', 'Completed'].includes(item.status) ? `<select class="sort-select" aria-label="Status" onchange="setStatus(${item.id}, this.value)">${['Available', 'Pending', 'Completed'].map(v => `<option ${v === item.status ? 'selected' : ''}>${v}</option>`).join('')}</select>` : `<span class="item-status status-removed">${item.status}</span>`}
                                ${['Completed', 'Suspended', 'Rejected'].includes(item.status) ? '' : `<button class="btn btn-small" onclick="openPost(${item.id})">Edit</button>
                                <button class="btn btn-secondary btn-small" onclick="deleteListing(${item.id}, this)">Delete</button>`}
                            ` : `
                                ${item.status !== 'Available' ? '' : `${item.type.includes('cash') ? `<button class="btn btn-small" onclick="openDeal(${item.id}, 'buy')">Buy</button>` : ''}
                                ${item.type.includes('swap') ? `<button class="btn btn-small" onclick="openDeal(${item.id}, 'swap')">Swap</button>` : ''}`}
                                <button class="btn btn-secondary btn-small" onclick="openMessageModal(${item.id})">Message</button>
                                <button class="btn btn-secondary btn-small" onclick="openReport(${item.id})">Report</button>
                            `}
                        </div>
                    </div>
                `;
            }).join('');
        }

        function filterCategory(cat, btn) {
            currentCategory = cat;
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            applyFilters();
        }

        function handleSearch() { applyFilters(); }
        function handleSort() { applyFilters(); }

        const savingBookmarks = new Set();

        async function toggleBookmark(id) {
            const dbId = listings.find(i => i.id === id).dbId;
            if (savingBookmarks.has(dbId)) return;
            savingBookmarks.add(dbId);
            const removing = watchlistIds.has(id);
            const { error } = removing
                ? await db.from('bookmarks').delete().eq('user_id', userId).eq('listing_id', dbId)
                : await db.from('bookmarks').insert({ user_id: userId, listing_id: dbId });
            savingBookmarks.delete(dbId);
            if (error) return showToast('Watchlist not saved: ' + error.message);
            const item = listings.find(i => i.dbId === dbId);
            if (item) removing ? watchlistIds.delete(item.id) : watchlistIds.add(item.id);
            applyFilters();
            showToast(removing ? 'Removed from watchlist.' : 'Added to watchlist.');
        }

        // Completed items leave the public feed; only the buyer still sees them there (the seller keeps them in Activity & Log)
        // Sold items stay visible to the seller and to the buyer, and are hidden from everyone else
        // Sold items stay visible to the seller, the buyer and admins only (the database enforces the same rule)
        const onFeed = item => item.status !== 'Completed' || item.owner === currentUser || accounts[currentUser]?.role === 'admin' || dealHistory.some(t => t.listingId === item.dbId);

        function applyFilters() {
            const query = document.getElementById('searchInput').value.toLowerCase();
            const typeVal = document.getElementById('typeFilter').value;
            const sortVal = document.getElementById('sortSelect').value;

            let filtered = listings.filter(item => {
                if (!onFeed(item)) return false;
                let matchesCat = true;
                if (currentCategory === 'Watchlist') matchesCat = watchlistIds.has(item.id);
                else if (currentCategory !== 'All') matchesCat = item.category === currentCategory;

                let matchesType = true;
                if (typeVal === 'cash') matchesType = item.type.includes('cash');
                if (typeVal === 'swap') matchesType = item.type.includes('swap');

                const matchesQuery = item.title.toLowerCase().includes(query) || item.location.toLowerCase().includes(query) || item.seller.toLowerCase().includes(query);
                const condition = document.getElementById('conditionFilter').value;
                if (['Suspended', 'Rejected', 'Archived'].includes(item.status) && item.owner !== currentUser) return false;
                return matchesCat && matchesType && matchesQuery && (condition === 'all' || item.condition === condition);
            });

            if (sortVal === 'title') filtered.sort((a, b) => a.title.localeCompare(b.title));
            else filtered.sort((a, b) => b.id - a.id);

            renderListings(filtered);
        }

        let dealMode = 'buy';

        function openDeal(id, mode) {
            dealMode = mode;
            currentSelectedItem = listings.find(i => i.id === id);
            const item = currentSelectedItem;
            document.getElementById('dealForm').reset();
            document.getElementById('dealTitle').textContent = `${mode === 'buy' ? 'Buy' : 'Swap'}: ${item.title}`;
            const buying = mode === 'buy';
            document.getElementById('dealInfo').classList.toggle('buy-price', buying);
            document.getElementById('dealInfo').textContent = buying ? `Price: ${item.price}` : `${item.condition}, from ${item.seller}. Meetup: ${item.location}.`;
            document.getElementById('offerNameGroup').style.display = buying ? 'none' : 'block';
            document.getElementById('offerName').required = !buying;
            document.getElementById('itemFields').style.display = buying ? 'none' : 'block';
            document.getElementById('includeBox').style.display = buying ? 'none' : 'grid';
            setSwapType(false);
            document.getElementById('offerCategory').value = item.category.toLowerCase();
            document.getElementById('offerCondition').value = 'Good';
            document.getElementById('dealSubmit').textContent = buying ? 'Confirm purchase request' : 'Send swap offer';
            openModal('dealModal');
        }

        // Suggested top-up: difference between the two items' reference values (category and condition)
        const catName = c => c.toLowerCase() === 'uniforms' ? 'Clothing' : titleCase(c);
        const CATEGORIES = ['textbooks', 'uniforms', 'technology', 'dorm', 'supplies'];
        const CONDITIONS = ['brand_new', 'like_new', 'good', 'fair'];

        async function calculateTopUp() {
            const category = currentSelectedItem.category.toLowerCase();
            const condition = currentSelectedItem.condition.toLowerCase().replace(/ /g, '_');
            const myCategory = document.getElementById('offerCategory').value;
            const myCondition = document.getElementById('offerCondition').value.toLowerCase().replace(/ /g, '_');
            const { data, error } = await db.from('reference_prices').select('*');
            const find = (cat, con) => data?.find(r => r.category === cat && r.condition === con);
            const theirs = find(category, condition), mine = find(myCategory, myCondition);
            const display = document.getElementById('calcResultDisplay');
            const basis = document.getElementById('calcBasis');
            if (error || !theirs || !mine) {
                display.textContent = 'No reference price yet';
                basis.textContent = 'Agree on a top-up with the owner.';
                return;
            }
            const diff = Math.round(theirs.value - mine.value);
            if (diff > 0) display.textContent = `Suggested top-up: you pay ₱${diff}`;
            else if (diff < 0) display.textContent = `Suggested top-up: owner pays you ₱${-diff}`;
            else display.textContent = 'Equal value, no top-up';
            basis.textContent = `Reference value: theirs ₱${Number(theirs.value)}, yours ₱${Number(mine.value)}.`;
            document.getElementById('topUpPayer').value = diff < 0 ? 'owner' : 'me';
            document.getElementById('topUpAmount').value = Math.abs(diff);
        }

        async function renderPrices() {
            const { data, error } = await db.from('reference_prices').select('*');
            const box = document.getElementById('priceTable');
            if (error) return box.innerHTML = `<p>Could not load prices: ${escapeHtml(error.message)}</p>`;
            box.innerHTML = `<table class="history-table"><thead><tr><th>Category</th>${CONDITIONS.map(c => `<th>${titleCase(c)}</th>`).join('')}</tr></thead><tbody>${CATEGORIES.map(cat =>
                `<tr><td>${catName(cat)}</td>${CONDITIONS.map(con => `<td><input type="number" min="0" class="form-control" style="min-width:80px" aria-label="${catName(cat)} ${titleCase(con)}"
                    value="${Number(data.find(r => r.category === cat && r.condition === con)?.value ?? 0)}" onchange="savePrice('${cat}', '${con}', this.value)"></td>`).join('')}</tr>`).join('')}</tbody></table>`;
        }

        async function savePrice(category, condition, value) {
            if (value === '' || Number(value) < 0) return showToast('Enter 0 or more.');
            const { data, error } = await db.from('reference_prices').update({ value: Number(value) }).match({ category, condition }).select();
            showToast(error ? error.message : data.length ? 'Price saved.' : 'Only an admin can change prices.');
        }

        let cashTopUp = false;

        function setSwapType(cash) {
            cashTopUp = cash;
            const on = cash && dealMode === 'swap';
            document.getElementById('adjustBox').style.display = on ? 'block' : 'none';
            document.getElementById('topUpAmount').disabled = !on;
            document.getElementById('regularBtn').setAttribute('aria-pressed', !cash);
            document.getElementById('cashBtn').setAttribute('aria-pressed', cash);
            hideSuggestion();
        }

        function hideSuggestion() { document.getElementById('topUpBox').style.display = 'none'; }

        async function showSuggestion() {
            await calculateTopUp();
            document.getElementById('topUpBox').style.display = 'block';
        }

        const sendingDeals = new Set();
        let dealHistory = [];

        async function handleDealSubmit(event) {
            event.preventDefault();
            const item = currentSelectedItem, swap = dealMode === 'swap';
            if (sendingDeals.has(item.dbId)) return;
            if (offers.some(o => o.listingId === item.dbId && o.mine && o.status === 'Pending')) return showToast('You already have a pending request for this item.');
            const price = Number((String(item.price).replace(/,/g, '').match(/\d+(\.\d+)?/) || [0])[0]);
            let top = price; // buying: the buyer pays the whole price
            if (swap) {
                const amount = cashTopUp ? Number(document.getElementById('topUpAmount').value) || 0 : 0;
                top = document.getElementById('topUpPayer').value === 'me' ? amount : -amount;
            }
            const requested = Math.max(price, top);
            const description = swap ? `${document.getElementById('offerName').value.trim()} (${document.getElementById('offerCondition').value})` : 'Purchase request';
            sendingDeals.add(item.dbId);
            const { error } = await db.from('swap_proposals').insert({ listing_id: item.dbId, proposer_id: userId, receiver_id: item.owner,
                offered_item_description: description, offered_item_value: requested - top, requested_item_value: requested });
            sendingDeals.delete(item.dbId);
            if (error) { alert('Request not sent: ' + error.message); closeModal('dealModal'); return loadListings(); }
            closeModal('dealModal');
            await loadDeals();
            showToast(swap ? 'Swap offer sent.' : 'Purchase request sent.');
        }

        async function loadDeals() {
            const [proposals, txns] = await Promise.all([
                db.from('swap_proposals').select('*').order('created_at', { ascending: false }),
                db.from('transactions').select('*').order('created_at', { ascending: false })
            ]);
            if (proposals.error || txns.error) return showToast('Could not load requests: ' + (proposals.error || txns.error).message);
            const names = await fetchNames([...proposals.data.flatMap(r => [r.proposer_id, r.receiver_id]), ...txns.data.flatMap(t => [t.buyer_id, t.seller_id])]);
            offers = proposals.data.map(r => {
                const item = listings.find(i => i.dbId === r.listing_id);
                return { id: r.id, listingId: r.listing_id, itemId: item?.id, item, title: item ? item.title : 'Listing unavailable',
                    mine: r.proposer_id === userId, proposerId: r.proposer_id,
                    other: names[r.proposer_id === userId ? r.receiver_id : r.proposer_id] || 'CSU user',
                    offer: r.offered_item_description, offered: Number(r.offered_item_value), top: Number(r.cash_top_up),
                    status: r.status === 'rejected' ? 'Declined' : titleCase(r.status) };
            });
            dealHistory = txns.data.filter(t => t.status === 'completed').map(t => ({ listingId: t.listing_id, title: t.listing_title, category: titleCase(t.category),
                seller: names[t.buyer_id === userId ? t.seller_id : t.buyer_id] || 'CSU user', price: dealTerms(t) }));
            renderInbox();
            renderHistory();
            applyFilters();
        }

        // Cash purchases show the price; swaps show what was exchanged
        function dealTerms(t) {
            const o = offers.find(x => x.id === t.proposal_id);
            if (o && o.offer !== 'Purchase request') {
                const cash = o.top > 0 ? `, buyer adds ₱${o.top}` : o.top < 0 ? `, owner adds ₱${-o.top}` : '';
                return `Swap: ${o.offer}${cash}`;
            }
            return t.agreed_price === null ? (t.agreed_terms || 'Swap') : '₱' + t.agreed_price;
        }

        async function fetchNames(ids) {
            const unique = [...new Set(ids)];
            if (!unique.length) return {};
            const { data } = await db.from('public_profiles').select('id, full_name').in('id', unique);
            return Object.fromEntries((data || []).map(p => [p.id, p.full_name]));
        }

        function renderHistory() {
            const tbody = document.getElementById('historyTableBody');
                        const historyItems = dealHistory.concat(listings.filter(i => i.status === 'Completed' && i.owner === currentUser && !dealHistory.some(t => t.listingId === i.dbId)));

            if (historyItems.length === 0) {
                tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); font-family: var(--font-mono);">No completed transactions.</td></tr>`;
                return;
            }

            tbody.innerHTML = historyItems.map(item => `
                <tr>
                    <td data-label="Item"><strong>${escapeHtml(item.title)}</strong></td>
                    <td data-label="Category" style="font-family: var(--font-mono); font-size: 11px; color: var(--accent);">${escapeHtml(catName(item.category))}</td>
                    <td data-label="With">${escapeHtml(item.seller)}</td>
                    <td data-label="Terms" style="font-family: var(--font-mono);">${escapeHtml(item.price)}</td>
                    <td data-label="Status"><span class="item-status status-completed">Completed</span></td>
                </tr>
            `).join('');
        }

        let slides = [], slideIndex = 0;

        function showSlide(step) {
            goToSlide((slideIndex + step + slides.length) % slides.length, step);
        }

        function goToSlide(index, direction = index - slideIndex) {
            if (index === slideIndex) return;
            slideIndex = index;
            const img = document.getElementById('mainPhoto');
            img.src = slides[index];
            const from = direction > 0 ? 60 : -60;
            if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
                img.animate([{ opacity: 0, transform: `translateX(${from}px) scale(.96)` }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'ease-out' });
            }
            document.querySelectorAll('.slide-dot').forEach((dot, n) => dot.classList.toggle('active', n === index));
        }

        function openView(id) {
            const item = listings.find(i => i.id === id);
            document.getElementById('viewTitle').textContent = item.title;
            slides = item.photos || [];
            slideIndex = 0;
            document.getElementById('viewPhoto').innerHTML = slides.length
                ? `<div class="slider">
                    <div class="slide-frame">
                      <img id="mainPhoto" src="${slides[0]}" alt="${escapeHtml(item.title)}">
                      ${slides.length > 1 ? `<button type="button" class="slide-arrow prev" aria-label="Previous photo" onclick="showSlide(-1)">‹</button>
                      <button type="button" class="slide-arrow next" aria-label="Next photo" onclick="showSlide(1)">›</button>` : ''}
                    </div>
                    ${slides.length > 1 ? `<div class="slide-dots">${slides.map((src, n) => `<button type="button" class="slide-dot${n ? '' : ' active'}" aria-label="Photo ${n + 1}" onclick="goToSlide(${n})"></button>`).join('')}</div>` : ''}
                  </div>`
                : `<div><span>${item.emoji}</span>No photo uploaded</div>`;
            document.getElementById('viewPrice').textContent = `${item.price} (${item.type_label})`;
            document.getElementById('viewDesc').textContent = item.description || '';
            const facts = { Condition: item.condition, Category: item.category, Seller: item.seller, Meetup: item.location, Status: item.status, Posted: item.date };
            document.getElementById('viewFacts').innerHTML = Object.entries(facts).map(([k, v]) => `<dt>${k}</dt><dd>${escapeHtml(v)}</dd>`).join('');
            openModal('viewModal');
        }

        document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal('viewModal'); });

        function openModal(id) { document.getElementById(id).classList.add('active'); }
        function closeModal(id) { document.getElementById(id).classList.remove('active'); }

        let chatId = null, chatItem = null, chatRows = [], convos = [], chatNames = {};

        const avatarCache = {};

        // Photos are private: fetch a temporary link for each one and reuse it for 50 minutes
        async function loadAvatars(ids) {
            const { data } = await db.from('public_profiles').select('id, avatar_url').in('id', ids);
            for (const p of data || []) {
                const old = avatarCache[p.id];
                if (!p.avatar_url) { delete avatarCache[p.id]; continue; }
                if (old && old.path === p.avatar_url && Date.now() - old.at < 3000000) continue;
                const { data: link } = await db.storage.from('avatars').createSignedUrl(p.avatar_url, 3600);
                if (link) avatarCache[p.id] = { path: p.avatar_url, url: link.signedUrl, at: Date.now() };
            }
        }

        const avatarHtml = (id, name) => avatarCache[id] ? `<img src="${avatarCache[id].url}" alt="">` : escapeHtml(name.charAt(0).toUpperCase());

        async function loadProfile() {
            const { data, error } = await db.from('profiles').select('*').eq('id', userId).single();
            if (error) return showToast('Could not load profile: ' + error.message);
            await loadAvatars([userId]);
            if (data.avatar_url && !avatarCache[userId]) {
                const { data: link } = await db.storage.from('avatars').createSignedUrl(data.avatar_url, 3600);
                if (link) avatarCache[userId] = { path: data.avatar_url, url: link.signedUrl, at: Date.now() };
            }
            const name = data.full_name || currentUser;
            document.getElementById('headerAvatar').innerHTML = document.getElementById('profilePhoto').innerHTML = avatarHtml(userId, name);
            document.getElementById('profileName').textContent = name;
            document.getElementById('profileEmail').textContent = currentUser;
            document.getElementById('profileInfo').innerHTML = [['College', data.college], ['Program', data.program], ['Year level', data.year_level],
                ['My listings', listings.filter(i => i.owner === currentUser).length]]
                .map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(String(value ?? '—'))}</dd></div>`).join('');
        }

        async function uploadAvatar(input) {
            const file = input.files[0];
            input.value = '';
            if (!file) return;
            try {
                // Crop to a centred square and shrink before uploading
                const image = await createImageBitmap(file);
                const side = Math.min(image.width, image.height);
                const canvas = document.createElement('canvas');
                canvas.width = canvas.height = 400;
                canvas.getContext('2d').drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 400, 400);
                const blob = await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.85));
                const path = `${userId}/${crypto.randomUUID()}.jpg`;
                const { error } = await db.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg' });
                if (error) return alert('Photo not uploaded: ' + error.message);
                const old = avatarCache[userId]?.path;
                const saved = await db.rpc('set_my_avatar', { p_path: path });
                if (saved.error) return alert('Photo not saved: ' + saved.error.message);
                if (old) await db.storage.from('avatars').remove([old]);
                delete avatarCache[userId];
                await loadProfile();
                showToast('Profile photo updated.');
            } catch (e) {
                alert('That file could not be read as a photo.');
            }
        }

        const otherId = c => c.participant_one === userId ? c.participant_two : c.participant_one;
        const initial = name => escapeHtml(name.charAt(0).toUpperCase());

        async function loadChats() {
            const [c, m] = await Promise.all([
                db.from('conversations').select('*'),
                db.from('messages').select('*').order('created_at')
            ]);
            if (c.error || m.error) return showToast('Could not load messages: ' + (c.error || m.error).message);
            chatNames = await fetchNames(c.data.map(otherId));
            convos = c.data;
            await loadAvatars(c.data.map(otherId));
            chatRows = m.data;
            if (chatId && !convos.some(x => x.id === chatId)) closeChat();
            renderThreads();
            renderChat();
        }

        function renderThreads() {
            const latest = new Map();
            chatRows.forEach(m => { latest.delete(m.conversation_id); latest.set(m.conversation_id, m); });
            document.getElementById('threadList').innerHTML = [...latest.values()].reverse().map(m => {
                const convo = convos.find(c => c.id === m.conversation_id);
                const item = convo && listings.find(i => i.dbId === convo.listing_id);
                if (!item) return '';
                const name = chatNames[otherId(convo)] || 'CSU user';
                return `<button type="button" class="msgr-thread${convo.id === chatId ? ' active' : ''}" onclick="openMessageModal(${item.id}, '${convo.id}')">
                    <span class="msgr-avatar">${avatarHtml(otherId(convo), name)}</span>
                    <div><strong>${escapeHtml(name)}</strong><small>${escapeHtml(item.title)}</small>
                    <small>${m.sender_id === userId ? 'You: ' : ''}${escapeHtml(m.content)}</small></div></button>`;
            }).join('') || '<p class="msgr-empty">No messages yet.</p>';
        }

        function renderChat() {
            const box = document.getElementById('chatBox');
            const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
            box.innerHTML = '';
            chatRows.filter(m => m.conversation_id === chatId).forEach(addBubble);
            if (atBottom) box.scrollTop = box.scrollHeight;
        }

        function closeChat() {
            chatId = chatItem = null;
            document.getElementById('msgr').classList.remove('open');
            renderThreads();
        }

        async function openMessageModal(id, conversationId) {
            const item = listings.find(i => i.id === id);
            if (!item) return;
            document.getElementById('msgText').value = '';
            switchAppTab('messages', document.querySelector('[onclick^="switchAppTab(\'messages\'"]'));
            await loadChats();
            chatItem = item;
            chatId = conversationId || convos.find(c => c.listing_id === item.dbId && item.owner !== currentUser)?.id || null;
            const convo = convos.find(c => c.id === chatId);
            const name = convo ? chatNames[otherId(convo)] || 'CSU user' : item.seller;
            document.getElementById('modalActionTitle').textContent = name;
            document.getElementById('chatAvatar').innerHTML = avatarHtml(convo ? otherId(convo) : item.sellerId, name);
            document.getElementById('messageItemSubtitle').textContent = `About: ${item.title}`;
            document.getElementById('msgr').classList.add('open');
            renderThreads();
            renderChat();
            const box = document.getElementById('chatBox');
            box.scrollTop = box.scrollHeight;
        }

        // Photo links last an hour, so reload the feed quietly when it gets old (never while a window is open)
        function refreshIfStale() {
            const busy = document.querySelector('.modal-overlay.active');
            if (currentUser && !busy && Date.now() - lastLoad > 40 * 60 * 1000) loadListings();
        }
        setInterval(refreshIfStale, 5 * 60 * 1000);
        document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshIfStale(); });

        // Check for new messages every 5 seconds while chat or the Messages tab is open
        setInterval(() => {
            if (document.getElementById('tabMessages').offsetParent) loadChats();
        }, 5000);

        function openPost(id) {
            editingId = id || null;
            editingDbId = listings.find(i => i.id === editingId)?.dbId || null;
            document.getElementById('postForm').reset();
            const item = listings.find(i => i.dbId === editingDbId);
            if (item) {
                const values = { postTitle: item.title, postDesc: item.description || '', postCategory: item.category, postCondition: item.condition, postPrice: item.price, postType: item.type, postLocation: item.location };
                for (const key in values) document.getElementById(key).value = values[key];
            }
            document.getElementById('postPhoto').required = false;
            document.getElementById('postSubmit').textContent = item ? 'Save changes' : 'Publish to Exchange';
            openModal('postModal');
        }

        async function handlePostSubmit(event) {
            event.preventDefault();
            const value = key => document.getElementById(key).value.trim();
            const type = value('postType') === 'cash+swap' ? 'cash_or_swap' : value('postType');
            const amount = value('postPrice').replace(/[₱,\s]/g, '');
            const price = /^\d+(\.\d+)?$/.test(amount) ? Number(amount) : null;
            if (type !== 'swap' && price === null) return showToast('Enter the price as a number, like 350.');
            const row = { title: value('postTitle'), description: value('postDesc'), category: value('postCategory').toLowerCase(),
                condition: value('postCondition').toLowerCase().replace(/ /g, '_'), price, trade_terms: price === null ? value('postPrice') : null,
                transaction_type: type, meetup_location: value('postLocation') };
            const files = [...document.getElementById('postPhoto').files];
            if (files.length > 5 || files.some(f => !['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size > 5 * 1024 * 1024)) return showToast('Choose up to 5 JPG, PNG or WebP images, 5 MB each.');
            const item = listings.find(i => i.dbId === editingDbId);
            if (!files.length && !item?.images?.length) return showToast('Add at least one photo.');
            const button = document.getElementById('postSubmit');
            if (button.disabled) return;
            button.disabled = true;
            const query = item ? db.from('listings').update(row).eq('id', item.dbId) : db.from('listings').insert({ ...row, seller_id: userId });
            const { data, error } = await query.select();
            if (error || !data.length) { button.disabled = false; return showToast(error ? error.message : 'You cannot change this listing.'); }
            const photoError = files.length ? await savePhotos(data[0].id, files, item?.images || []) : null;
            button.disabled = false;
            closeModal('postModal');
            await loadListings();
            if (photoError) alert('Listing saved, but photos failed: ' + photoError.message);
            else showToast(item ? 'Changes saved.' : 'Listing published.');
        }

        async function setStatus(id, status) {
            const item = listings.find(i => i.id === id);
            const { data, error } = await db.from('listings').update({ status: status.toLowerCase() }).eq('id', item.dbId).select();
            await loadListings();
            showToast(error ? error.message : data.length ? `Status changed to ${status}.` : 'You cannot change this listing.');
        }

        async function deleteListing(id, button) {
            if (button.textContent !== 'Confirm delete') { button.textContent = 'Confirm delete'; return; }
            const images = listings.find(i => i.id === id).images || [];
            const { data, error } = await db.from('listings').delete().eq('id', listings.find(i => i.id === id).dbId).select();
            if (error || !data.length) return showToast(error ? error.message : 'You cannot delete this listing.');
            if (images.length) await db.storage.from(BUCKET).remove(images.map(p => p.storage_path));
            removeListing(id);
            showToast('Listing deleted.');
        }

        function removeListing(id) {
            listings = listings.filter(i => i.id !== id);
            reports = reports.filter(r => r.id !== id);
            watchlistIds.delete(id);
            applyFilters();
        }

        function describeOffer(o) {
            if (o.offer === 'Purchase request' && o.offered === 0) return `wants to buy for ₱${o.top}`;
            const cash = o.top > 0 ? `, buyer adds ₱${o.top}` : o.top < 0 ? `, owner adds ₱${-o.top}` : ', no cash';
            return `offers ${o.offer}${cash}`;
        }

        function offerCard(o) {
            const button = (label, call, secondary) => `<button class="btn btn-small${secondary ? ' btn-secondary' : ''}" onclick="${call}">${label}</button>`;
            const buying = o.offer === 'Purchase request';
            let actions = '';
            if (o.status === 'Pending') actions = o.mine ? button('Cancel request', `cancelOffer('${o.id}')`, true)
                : button('Accept', `answerOffer('${o.id}', true)`) + button('Decline', `answerOffer('${o.id}', false)`, true);
            else if (o.status === 'Accepted' && !o.mine && o.item && ['Available', 'Pending'].includes(o.item.status)) actions = button('Mark as completed', `completeDeal('${o.id}')`);
            const amount = Math.abs(o.top);
            const cash = buying ? `₱${o.top}` : !o.top ? 'No cash' : (o.top > 0) === o.mine ? `You add ₱${amount}` : `${o.top > 0 ? 'Buyer' : 'Owner'} adds ₱${amount}`;
            const item = buying ? 'Purchase with cash' : escapeHtml(o.offer);
            return `<article class="offer-card ${o.status.toLowerCase()}">
                <div class="offer-top"><div><small>${buying ? 'Buy request' : 'Swap offer'} ${o.mine ? 'to' : 'from'} ${escapeHtml(o.other)}</small><h3>${escapeHtml(o.title)}</h3></div>
                    <span class="offer-badge">${o.status}</span></div>
                <dl class="offer-details">
                    <div><dt>${o.mine ? 'You offer' : 'They offer'}</dt><dd>${item}</dd></div>
                    <div><dt>${buying ? 'Price' : 'Cash top-up'}</dt><dd>${cash}</dd></div>
                </dl>
                ${actions ? `<div class="offer-actions">${actions}</div>` : ''}</article>`;
        }

        function renderInbox() {
            const groups = [
                ['Needs your response', o => !o.mine && (o.status === 'Pending' || (o.status === 'Accepted' && o.item && ['Available', 'Pending'].includes(o.item.status)))],
                ['Waiting for the owner', o => o.mine && o.status === 'Pending'],
                ['Past offers', () => true]
            ];
            let rest = offers;
            const html = groups.map(([title, test]) => {
                const found = rest.filter(test);
                rest = rest.filter(o => !found.includes(o));
                return found.length ? `<h2 class="offer-group">${title} <span>${found.length}</span></h2>${found.map(offerCard).join('')}` : '';
            }).join('');
            document.getElementById('inbox').innerHTML = html || '<p class="offer-empty">No offers yet.</p>';
        }

        async function runDeal(name, args, success) {
            const { error } = await db.rpc(name, args);
            if (error) alert(error.message);
            else showToast(success);
            await loadListings();
        }

        async function answerOffer(id, accept) {
            const o = offers.find(x => x.id === id);
            if (!accept) return runDeal('respond_to_proposal', { p_proposal: id, p_accept: false }, 'Request declined.');
            const { error } = await db.rpc('respond_to_proposal', { p_proposal: id, p_accept: true });
            if (error) return alert(error.message);
            // Accepting also completes the listing, so nobody else can buy or swap it
            return runDeal('complete_listing', { p_listing_id: o.listingId, p_buyer_id: o.proposerId }, 'Deal completed.');
        }

        function cancelOffer(id) {
            return runDeal('cancel_proposal', { p_proposal: id }, 'Request cancelled.');
        }

        function completeDeal(id) {
            const o = offers.find(x => x.id === id);
            return runDeal('complete_listing', { p_listing_id: o.listingId, p_buyer_id: o.proposerId }, 'Deal completed.');
        }

        function openReport(id) { reportId = id; reportDbId = listings.find(i => i.id === id)?.dbId; openModal('reportModal'); }

        async function handleReport(event) {
            event.preventDefault();
            const item = listings.find(i => i.dbId === reportDbId);
            if (!item) return;
            const { error } = await db.from('reports').insert({ listing_id: item.dbId, reporter_id: userId,
                reason: document.getElementById('reportReason').value, status: 'pending' });
            if (error) return alert('Report not sent: ' + error.message);
            closeModal('reportModal');
            showToast('Report sent to the admin.');
        }

        async function renderAdmin() {
            renderPrices();
            const list = document.getElementById('reportList');
            const { data, error } = await db.from('reports').select('*').eq('status', 'pending').order('created_at', { ascending: false });
            if (error) return list.innerHTML = `<p>Could not load reports: ${escapeHtml(error.message)}</p>`;
            list.innerHTML = data.map(r => {
                const item = listings.find(i => i.dbId === r.listing_id);
                return `<div class="action-box"><p><strong>${escapeHtml(item ? item.title : 'Listing unavailable')}</strong>${item ? ' by ' + escapeHtml(item.seller) : ''}: ${escapeHtml(titleCase(r.reason))}</p>
                    <button class="btn btn-small" onclick="removeReported('${r.id}')">Remove listing</button>
                    <button class="btn btn-small" onclick="suspendSeller('${r.id}', '${r.listing_id}')">Suspend seller</button>
                    <button class="btn btn-secondary btn-small" onclick="resolveReport('${r.id}', 'dismiss')">Dismiss</button></div>`;
            }).join('') || '<p>No reports.</p>';
        }

        async function resolveReport(id, decision) {
            const { error } = await db.rpc('resolve_report', { p_report: id, p_decision: decision, p_listing_action: decision === 'action' ? 'suspend' : null });
            if (error) return alert(error.message);
            showToast('Report resolved.');
            await loadListings();
            renderAdmin();
        }

        async function removeReported(id) {
            if (!confirm('Delete this listing permanently? Its chats and offers are deleted too.')) return;
            const { error } = await db.rpc('admin_delete_listing', { p_report: id });
            if (error) return alert(error.message);
            showToast('Listing deleted.');
            await loadListings();
            renderAdmin();
        }

        async function suspendSeller(reportId, listingId) {
            const item = listings.find(i => i.dbId === listingId);
            if (!item) return alert('Listing unavailable.');
            if (item.owner === currentUser) return alert('You cannot suspend yourself.');
            if (!confirm(`Suspend ${item.seller} and remove this listing?`)) return;
            const { error } = await db.rpc('admin_set_verification', { p_user: item.owner, p_status: 'suspended' });
            if (error) return alert(error.message);
            await resolveReport(reportId, 'action');
        }

        function addBubble(message) {
            const bubble = document.createElement('div');
            bubble.className = 'bubble' + (message.sender_id === userId ? ' me' : '');
            bubble.textContent = message.content;
            document.getElementById('chatBox').appendChild(bubble);
        }

        async function handleMessageSubmit(event) {
            event.preventDefault();
            const input = document.getElementById('msgText');
            const body = input.value.trim();
            if (!body || !chatItem) return;
            if (!chatId) {
                const { data, error } = await db.rpc('get_or_create_conversation', { p_listing_id: chatItem.dbId });
                if (error) return alert('Message not sent: ' + error.message);
                chatId = data;
            }
            const { error } = await db.from('messages').insert({ conversation_id: chatId, sender_id: userId, content: body });
            if (error) return alert('Message not sent: ' + error.message);
            input.value = '';
            await loadChats();
            const box = document.getElementById('chatBox');
            box.scrollTop = box.scrollHeight;
        }

        function showToast(text) {
            const toast = document.getElementById('toast');
            document.getElementById('toastText').textContent = text;
            toast.classList.add('active');
            setTimeout(() => { toast.classList.remove('active'); }, 3000);
        }

        function escapeHtml(str) {
            return (str || '').replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
        }
    
        db.auth.onAuthStateChange((event, session) => {
            // setTimeout avoids calling Supabase from inside its own callback
            if (session && !currentUser) setTimeout(() => { if (!currentUser) enterApp(session.user); }, 0);
        });
    
        const photoInput = document.getElementById('postPhoto');
        function showPreviews() {
            const files = [...photoInput.files];
            document.getElementById('uploadText').textContent = files.length ? `${files.length} photo${files.length > 1 ? 's' : ''} selected` : 'Choose photos or drag them here';
            const box = document.getElementById('uploadPreview');
            box.querySelectorAll('img').forEach(img => URL.revokeObjectURL(img.src));
            box.replaceChildren(...files.map(file => Object.assign(new Image(), { src: URL.createObjectURL(file), alt: file.name })));
        }
        photoInput.addEventListener('change', showPreviews);
        // reset fires before the fields are cleared, so wait one tick
        document.getElementById('postForm').addEventListener('reset', () => setTimeout(showPreviews, 0));
    
        // Swipe between photos on phones
        let touchX = null;
        const viewPhoto = document.getElementById('viewPhoto');
        viewPhoto.addEventListener('touchstart', e => { touchX = e.touches[0].clientX; }, { passive: true });
        viewPhoto.addEventListener('touchend', e => {
            const moved = e.changedTouches[0].clientX - touchX;
            if (slides.length > 1 && Math.abs(moved) > 50) showSlide(moved < 0 ? 1 : -1);
        });
    
        // Supabase sends sign-in errors back in the address bar; show them instead of a silent login screen
        (function showSignInError() {
            const params = new URLSearchParams(location.hash.replace(/^#/, '') + '&' + location.search.replace(/^\?/, ''));
            const reason = params.get('error_description') || params.get('error');
            if (!reason) return;
            const text = /database error|carsu|not allowed|new user/i.test(reason)
                ? 'Sign-in failed. Use your @carsu.edu.ph Google account.'
                : 'Sign-in failed: ' + reason.replace(/\+/g, ' ');
            showAuthError(text);
            history.replaceState(null, '', location.pathname);
        })();

        // Phones: fade the edge of the tab bar while more tabs are off-screen
        (function tabHints() {
            const bar = document.querySelector('.nav-tabs');
            const update = () => {
                bar.classList.toggle('more-right', bar.scrollWidth - bar.clientWidth - bar.scrollLeft > 4);
                bar.classList.toggle('more-left', bar.scrollLeft > 4);
            };
            bar.addEventListener('scroll', update, { passive: true });
            addEventListener('resize', update);
            new ResizeObserver(update).observe(bar);
            update();
        })();
