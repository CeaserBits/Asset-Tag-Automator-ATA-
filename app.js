document.addEventListener('alpine:init', () => {
    Alpine.data('assetApp', () => ({
        currentMode: 'home', // home, manual, excel, glpi
        isLoading: false,
        notifications: [], // Array of {id, title, message, type}

        // Settings
        settings: {
            ticketWidth: 50,
            ticketHeight: 30,
            logoData: null, // Base64 string
            glpiUrl: '',
            glpiAppToken: '',
            glpiUserToken: '',
            // QR Style
            qrColor: '#000000',
            qrBgColor: '#ffffff',
            embedLogo: false,
            logoSize: 20,
            // Print Margins (mm)
            printMarginTop: 0,
            printMarginRight: 0,
            printMarginBottom: 0,
            printMarginBottom: 0,
            printMarginLeft: 0,
            // Right Side Content
            rightSideMode: 'text', // 'text' or 'qr'
            rightSideQrData: 'serial' // 'serial', 'pcname', 'glpiid'
        },

        // Manual Mode Data
        manualInput: {
            pcName: '',
            processor: '',
            ram: '',
            hdd: '',
            serial: '',
            glpiId: ''
        },

        // Excel Mode Data
        excelData: [],

        // GLPI Mode Data
        glpiData: [],
        selectedGlpiItems: [],

        initApp() {
            this.loadSettings();

            // Setup drag and drop listeners for the whole document to prevent default behavior
            document.addEventListener('dragover', e => e.preventDefault());
            document.addEventListener('drop', e => e.preventDefault());

            // Watchers for Previews
            this.$watch('excelData', () => this.updateExcelPreview());
            this.$watch('selectedGlpiItems', () => this.updateGlpiPreview());
        },

        // --- Notification System ---
        showNotification(title, message, type = 'info') {
            const id = Date.now();
            this.notifications.push({ id, title, message, type });
            // Auto remove after 5 seconds
            setTimeout(() => {
                this.removeNotification(id);
            }, 5000);
        },

        removeNotification(id) {
            this.notifications = this.notifications.filter(n => n.id !== id);
        },

        loadSettings() {
            const saved = localStorage.getItem('assetTagSettings');
            if (saved) {
                this.settings = { ...this.settings, ...JSON.parse(saved) };
            }
        },

        saveSettings() {
            localStorage.setItem('assetTagSettings', JSON.stringify(this.settings));
            this.showNotification('Settings Saved', 'Your configuration has been updated.', 'success');
        },

        // --- Logo Handling ---
        handleLogoUpload(event) {
            const file = event.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = (e) => {
                this.settings.logoData = e.target.result;
                this.saveSettings(); // Notification handled in saveSettings
            };
            reader.readAsDataURL(file);
        },

        clearLogo() {
            this.settings.logoData = null;
            this.saveSettings();
        },

        // --- Excel Handling ---
        handleExcelFileSelect(event) {
            const file = event.target.files[0];
            if (file) this.processExcelFile(file);
        },

        handleExcelDrop(event) {
            const file = event.dataTransfer.files[0];
            if (file && file.name.endsWith('.xlsx')) {
                this.processExcelFile(file);
            } else {
                this.showNotification('Invalid File', 'Please drop a valid .xlsx file.', 'error');
            }
        },

        processExcelFile(file) {
            readXlsxFile(file).then((rows) => {
                // Assume first row is header
                const headers = rows[0];
                const data = rows.slice(1);

                // Map columns based on headers (simple index finding)
                const getIdx = (name) => headers.findIndex(h => h && h.toString().toLowerCase().includes(name.toLowerCase()));

                const idxName = getIdx('PCName');
                const idxProc = getIdx('Processor');
                const idxRam = getIdx('RAM');
                const idxHdd = getIdx('HDD');
                const idxSerial = getIdx('Serial');
                const idxGlpi = getIdx('GLPI_ID');

                this.excelData = data.map(row => ({
                    PCName: row[idxName] || '',
                    Processor: row[idxProc] || '',
                    RAM: row[idxRam] || '',
                    HDD: row[idxHdd] || '',
                    Serial: row[idxSerial] || '',
                    GLPI_ID: row[idxGlpi] || ''
                }));
                this.showNotification('Import Successful', `Loaded ${this.excelData.length} assets from Excel.`, 'success');
            }).catch(err => {
                console.error(err);
                this.showNotification('Import Failed', 'Error parsing Excel file. Ensure it is valid.', 'error');
            });
        },

        printSelectedExcel() {
            if (this.excelData.length === 0) {
                this.showNotification('No Data', 'No assets to print.', 'error');
                return;
            }
            this.printTags(this.excelData);
        },

        // --- GLPI Handling ---
        async testConnection() {
            if (!this.settings.glpiUrl || !this.settings.glpiAppToken || !this.settings.glpiUserToken) {
                this.showNotification('Configuration Missing', 'Please configure GLPI API settings first.', 'error');
                return;
            }

            this.isLoading = true;

            try {
                const sessionResp = await axios.get(`${this.settings.glpiUrl}/apirest.php/initSession`, {
                    headers: {
                        'App-Token': this.settings.glpiAppToken,
                        'Authorization': `user_token ${this.settings.glpiUserToken}`
                    }
                });

                const sessionToken = sessionResp.data.session_token;

                // Kill session immediately
                await axios.get(`${this.settings.glpiUrl}/apirest.php/killSession`, {
                    headers: {
                        'App-Token': this.settings.glpiAppToken,
                        'Session-Token': sessionToken
                    }
                });

                this.showNotification('Connection Successful', 'GLPI server is reachable and authenticated.', 'success');
            } catch (error) {
                console.error(error);
                this.showNotification('Connection Failed', 'Could not connect to GLPI. Check settings and network.', 'error');
            } finally {
                this.isLoading = false;
            }
        },

        async fetchGlpiAssets() {
            if (!this.settings.glpiUrl || !this.settings.glpiAppToken || !this.settings.glpiUserToken) {
                this.showNotification('Configuration Missing', 'Please configure GLPI API settings first.', 'error');
                return;
            }

            this.isLoading = true;
            this.glpiData = [];
            this.selectedGlpiItems = [];

            try {
                // 1. Init Session
                const sessionResp = await axios.get(`${this.settings.glpiUrl}/apirest.php/initSession`, {
                    headers: {
                        'App-Token': this.settings.glpiAppToken,
                        'Authorization': `user_token ${this.settings.glpiUserToken}`
                    }
                });

                const sessionToken = sessionResp.data.session_token;
                const headers = {
                    'App-Token': this.settings.glpiAppToken,
                    'Session-Token': sessionToken
                };

                // 2. Fetch Computers
                const computersResp = await axios.get(`${this.settings.glpiUrl}/apirest.php/Computer`, {
                    headers: headers,
                    params: {
                        'sort': 'date_mod',
                        'order': 'DESC',
                        'range': '0-20', // Limit to 20 for performance with sub-queries
                        'expand_dropdowns': 'true'
                    }
                });

                // 3. Process Data & Fetch Components
                const computers = computersResp.data;
                const enrichedComputers = [];

                for (const comp of computers) {
                    // Parallel fetch for components
                    const [procResp, memResp, diskResp] = await Promise.allSettled([
                        axios.get(`${this.settings.glpiUrl}/apirest.php/Computer/${comp.id}/Item_DeviceProcessor`, { headers, params: { expand_dropdowns: true } }),
                        axios.get(`${this.settings.glpiUrl}/apirest.php/Computer/${comp.id}/Item_DeviceMemory`, { headers, params: { expand_dropdowns: true } }),
                        axios.get(`${this.settings.glpiUrl}/apirest.php/Computer/${comp.id}/Item_DeviceHardDrive`, { headers, params: { expand_dropdowns: true } })
                    ]);

                    // Helper to extract name
                    const getName = (res) => {
                        if (res.status === 'fulfilled' && res.value.data && res.value.data.length > 0) {
                            // Try to get the specific designation or model
                            // GLPI structure varies, usually it's in the expanded dropdown or a linked item
                            // For simplicity, we take the first item's designation or name
                            // Note: This depends heavily on GLPI version and plugin structure.
                            // We'll attempt to read 'designation' or fall back to generic.
                            const item = res.value.data[0];
                            // If expand_dropdowns worked, we might have nested objects.
                            // Often the link table just gives us IDs, but with expand_dropdowns we might get more.
                            // Let's try to construct a string.
                            return Object.values(item).find(v => typeof v === 'string' && v.length > 2) || 'Unknown';
                        }
                        return 'N/A';
                    };

                    // Better parsing logic for GLPI components
                    // GLPI returns Item_Device* entries. We need to look at the linked device properties if possible,
                    // or just use the raw data if available.
                    // Since we can't easily traverse deep links without more calls, we'll try to grab the most likely field.

                    let proc = 'N/A';
                    if (procResp.status === 'fulfilled' && procResp.value.data.length > 0) {
                        // Often the designation is in a linked table, but let's check if we have a friendly name
                        // In many GLPI setups, the 'designation' field in the pivot table is empty, 
                        // and we need to look up the DeviceProcessor table. 
                        // For this v1.2 implementation, we will try to use what we have or a placeholder if complex.
                        // A common field is 'frequence' or 'designation'.
                        const p = procResp.value.data[0];
                        proc = p.designation || p.frequence || 'Intel/AMD';
                    }

                    let ram = 'N/A';
                    if (memResp.status === 'fulfilled' && memResp.value.data.length > 0) {
                        // Sum up RAM if multiple sticks?
                        // For now, just count them or show first.
                        const total = memResp.value.data.reduce((acc, m) => acc + (parseInt(m.size) || 0), 0);
                        ram = total > 0 ? `${total}MB` : 'N/A';
                    }

                    let hdd = 'N/A';
                    if (diskResp.status === 'fulfilled' && diskResp.value.data.length > 0) {
                        const total = diskResp.value.data.reduce((acc, d) => acc + (parseInt(d.capacity) || 0), 0);
                        hdd = total > 0 ? `${total}MB` : 'N/A';
                    }

                    enrichedComputers.push({
                        id: comp.id,
                        name: comp.name,
                        serial: comp.serial,
                        date_mod: comp.date_mod,
                        processor: proc,
                        ram: ram,
                        hdd: hdd
                    });
                }

                this.glpiData = enrichedComputers;

                // Kill session
                await axios.get(`${this.settings.glpiUrl}/apirest.php/killSession`, {
                    headers: {
                        'App-Token': this.settings.glpiAppToken,
                        'Session-Token': sessionToken
                    }
                });

                this.showNotification('Fetch Successful', `Retrieved ${this.glpiData.length} assets from GLPI.`, 'success');

            } catch (error) {
                console.error(error);
                this.showNotification('Fetch Failed', 'Failed to retrieve assets from GLPI. Check console for details.', 'error');
            } finally {
                this.isLoading = false;
            }
        },

        toggleSelection(id) {
            if (this.selectedGlpiItems.includes(id)) {
                this.selectedGlpiItems = this.selectedGlpiItems.filter(i => i !== id);
            } else {
                this.selectedGlpiItems.push(id);
            }
        },

        toggleSelectAll(e) {
            if (e.target.checked) {
                this.selectedGlpiItems = this.glpiData.map(d => d.id);
            } else {
                this.selectedGlpiItems = [];
            }
        },

        formatDate(dateString) {
            if (!dateString) return '';
            return new Date(dateString).toLocaleString();
        },

        printSelectedGlpi() {
            if (this.selectedGlpiItems.length === 0) {
                this.showNotification('No Selection', 'Please select at least one asset to print.', 'error');
                return;
            }
            const selectedAssets = this.glpiData.filter(d => this.selectedGlpiItems.includes(d.id)).map(d => ({
                pcName: d.name,
                processor: d.processor,
                ram: d.ram,
                hdd: d.hdd,
                serial: d.serial,
                glpiId: d.id,
                url: `${this.settings.glpiUrl}/front/computer.form.php?id=${d.id}`
            }));
            this.printTags(selectedAssets);
        },

        // --- Manual Mode ---
        generateManualTag() {
            if (!this.manualInput.pcName) {
                this.showNotification('Input Required', 'PC Name is required.', 'error');
                return;
            }
            this.printTags([{
                pcName: this.manualInput.pcName,
                processor: this.manualInput.processor,
                ram: this.manualInput.ram,
                hdd: this.manualInput.hdd,
                serial: this.manualInput.serial,
                glpiId: this.manualInput.glpiId,
                url: this.manualInput.glpiId ? `${this.settings.glpiUrl}/front/computer.form.php?id=${this.manualInput.glpiId}` : ''
            }]);
        },

        // --- Preview Logic ---
        async updateManualPreview() {
            const container = document.getElementById('manual-preview-container');
            if (!container) return;

            container.innerHTML = '';

            // Mock Asset
            const asset = {
                pcName: this.manualInput.pcName || 'WS-DEMO-01',
                processor: this.manualInput.processor || 'i7-12700K',
                ram: this.manualInput.ram || '32GB',
                hdd: this.manualInput.hdd || '1TB NVMe',
                serial: this.manualInput.serial || 'SN12345678',
                glpiId: this.manualInput.glpiId || '1001',
                url: `https://glpi.example.com/front/computer.form.php?id=${this.manualInput.glpiId || '1001'}`
            };

            this.createTagElement(asset).then(tag => {
                container.appendChild(tag);
            });
        },

        async updateExcelPreview() {
            const container = document.getElementById('excel-preview-container');
            if (!container) return;

            if (this.excelData.length === 0) {
                container.innerHTML = '';
                return;
            }

            const asset = {
                pcName: this.excelData[0].PCName,
                processor: this.excelData[0].Processor,
                ram: this.excelData[0].RAM,
                hdd: this.excelData[0].HDD,
                serial: this.excelData[0].Serial,
                glpiId: this.excelData[0].GLPI_ID,
                url: this.excelData[0].GLPI_ID ? `${this.settings.glpiUrl}/front/computer.form.php?id=${this.excelData[0].GLPI_ID}` : ''
            };
            const tag = await this.createTagElement(asset);
            container.innerHTML = '';
            container.appendChild(tag);
        },

        async updateGlpiPreview() {
            const container = document.getElementById('glpi-preview-container');
            if (!container) return;

            if (this.selectedGlpiItems.length === 0) {
                container.innerHTML = `
                            <div class="text-center text-slate-500">
                                <p class="text-sm">Select an asset to preview</p>
                            </div>`;
                return;
            }

            const lastSelectedId = this.selectedGlpiItems[this.selectedGlpiItems.length - 1];
            const rawAsset = this.glpiData.find(a => a.id === lastSelectedId);

            if (rawAsset) {
                const asset = {
                    pcName: rawAsset.name,
                    processor: rawAsset.processor,
                    ram: rawAsset.ram,
                    hdd: rawAsset.hdd,
                    serial: rawAsset.serial,
                    glpiId: rawAsset.id,
                    url: `${this.settings.glpiUrl}/front/computer.form.php?id=${rawAsset.id}`
                };
                const tag = await this.createTagElement(asset);
                container.innerHTML = '';
                container.appendChild(tag);
            }
        },

        // --- Tag Generation Logic (Shared) ---
        async createTagElement(asset) {
            const tag = document.createElement('div');
            tag.className = 'asset-tag';
            tag.style.width = `${this.settings.ticketWidth}mm`;
            tag.style.height = `${this.settings.ticketHeight}mm`;
            tag.style.flexShrink = '0'; // Prevent shrinking in preview

            // Left: QR Code
            const qrContainer = document.createElement('div');
            qrContainer.className = 'qr-container';
            tag.appendChild(qrContainer);

            // Generate QR Code using qr-code-styling
            const qrCode = new QRCodeStyling({
                width: 300, // Render larger for better quality, CSS scales it down
                height: 300,
                data: asset.url,
                image: (this.settings.embedLogo && this.settings.logoData) ? this.settings.logoData : null,
                dotsOptions: {
                    color: this.settings.qrColor,
                    type: this.settings.qrDotsType
                },
                backgroundOptions: {
                    color: this.settings.qrBgColor,
                },
                imageOptions: {
                    crossOrigin: "anonymous",
                    margin: 0,
                    imageSize: this.settings.logoSize / 100 // Convert % to 0-1
                },
                cornersSquareOptions: {
                    type: this.settings.qrCornersSquareType,
                    color: this.settings.qrColor
                },
                cornersDotOptions: {
                    type: this.settings.qrCornersDotType,
                    color: this.settings.qrColor
                }
            });

            // Append QR to container
            qrCode.append(qrContainer);

            // Right Side Content
            if (this.settings.rightSideMode === 'qr') {
                const rightQrContainer = document.createElement('div');
                rightQrContainer.className = 'qr-container';
                rightQrContainer.style.width = '48%'; // Match left side

                // Determine data for 2nd QR
                let qrData = asset.serial;
                if (this.settings.rightSideQrData === 'pcname') qrData = asset.pcName;
                if (this.settings.rightSideQrData === 'glpiid') qrData = asset.glpiId;

                const qrCodeRight = new QRCodeStyling({
                    width: 300,
                    height: 300,
                    data: qrData || 'N/A',
                    dotsOptions: { color: this.settings.qrColor, type: this.settings.qrDotsType },
                    backgroundOptions: { color: this.settings.qrBgColor },
                    cornersSquareOptions: { type: this.settings.qrCornersSquareType, color: this.settings.qrColor },
                    cornersDotOptions: { type: this.settings.qrCornersDotType, color: this.settings.qrColor }
                });
                qrCodeRight.append(rightQrContainer);
                tag.appendChild(rightQrContainer);
            } else {
                // Default Text Info
                const infoContainer = document.createElement('div');
                infoContainer.className = 'flex-1 pl-2 flex flex-col justify-center text-[10px] leading-tight overflow-hidden';
                infoContainer.style.fontFamily = 'Arial, sans-serif';

                const addInfo = (label, value, isBold = false) => {
                    if (value) {
                        const p = document.createElement('p');
                        p.className = 'truncate';
                        p.innerHTML = `<span class="text-gray-500">${label}:</span> <span class="${isBold ? 'font-bold text-black' : 'text-gray-800'}">${value}</span>`;
                        infoContainer.appendChild(p);
                    }
                };

                addInfo('PC', asset.pcName, true);
                addInfo('CPU', asset.processor);
                addInfo('RAM', asset.ram);
                addInfo('HDD', asset.hdd);
                addInfo('SN', asset.serial);
                if (asset.glpiId) addInfo('ID', asset.glpiId);

                tag.appendChild(infoContainer);
            }

            return tag;
        },

        // --- Printing Logic ---
        async printTags(assets) {
            const printArea = document.getElementById('print-area');
            printArea.innerHTML = '';

            // Apply Print Margins
            printArea.style.paddingTop = `${this.settings.printMarginTop}mm`;
            printArea.style.paddingRight = `${this.settings.printMarginRight}mm`;
            printArea.style.paddingBottom = `${this.settings.printMarginBottom}mm`;
            printArea.style.paddingLeft = `${this.settings.printMarginLeft}mm`;

            // Set CSS Variables for Print
            document.documentElement.style.setProperty('--ticket-width', `${this.settings.ticketWidth}mm`);
            document.documentElement.style.setProperty('--ticket-height', `${this.settings.ticketHeight}mm`);

            // Force Print Size Option
            if (this.settings.forcePrintSize) {
                const style = document.createElement('style');
                style.innerHTML = `@page { size: ${this.settings.ticketWidth}mm ${this.settings.ticketHeight}mm; margin: 0; }`;
                printArea.appendChild(style);
            }

            for (const asset of assets) {
                const tag = await this.createTagElement(asset);
                printArea.appendChild(tag);
            }

            // Wait for images/canvases to render
            setTimeout(() => {
                window.print();
            }, 500);
        },
    }));
});
