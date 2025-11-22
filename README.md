# Enterprise Asset Tag Automator v1.2.1

## 🏷️ Project Description

The **Enterprise Asset Tag Automator** is a utility tool designed to quickly generate printable asset tags, complete with configurable data fields and embeddable QR codes. It is a single-page, serverless web application that runs directly in the browser.

This tool supports multiple modes for input, making it flexible for various IT and inventory management scenarios.

## ✨ Key Features

* **Three Input Modes:**
    * **Manual Entry:** Quickly generate a single asset tag by typing in the details (PC Name, Serial, RAM, etc.).
    * **Excel Import:** Bulk-generate tags by uploading a standard `.xlsx` spreadsheet file.
    * **GLPI Integration:** Fetch asset data directly from a **GLPI (Gestionnaire Libre de Parc Informatique)** server using its API and generate tags for selected items.
* **Customizable Tag Design:**
    * Set custom **Width and Height** for the printed tags (in mm).
    * Control **QR Code Style**, color, background, and embed a logo.
    * Configure **Print Margins** for precision printing.
* **Live Preview:** See a real-time preview of the generated tag based on your configuration and data.

## ⚙️ Technologies Used

* **HTML** (Structure)
* **CSS** (Styling, using **Tailwind CSS** via CDN)
* **JavaScript** (Core logic and data handling)
* **Alpine.js** (Frontend reactivity and state management)
* **qr-code-styling.js** (For QR code generation)
* **Axios** (For HTTP requests, used for GLPI API communication)
* **read-excel-file** (For handling spreadsheet data)

## 🚀 Getting Started

Since this is a client-side application, no server installation is required.

1.  **Clone the Repository:**
    ```bash
    git clone [your-repository-url]
    cd asset-tag-automator
    ```
2.  **Open in Browser:**
    Open the `index.html` file directly in any modern web browser.
    ```bash
    open index.html
    # OR
    start index.html
    ```
3.  **Start Generating:**
    * Navigate between the **Manual Entry**, **Excel Import**, or **GLPI Fetch** modes from the home screen.
    * Configure your tag dimensions and QR code style in the left sidebar settings.

### Excel Import Notes

For successful import, your Excel file should contain columns that map to the expected asset properties. The script attempts to find headers like:

* `PCName`
* `Processor`
* `RAM`
* `HDD`
* `Serial`
* `GLPI_ID`

### GLPI Integration Notes

To use the GLPI integration feature, you must configure the following settings in the application:

* **GLPI URL** (e.g., `https://my.glpi.com`)
* **App Token**
* **User Token**

These are required for API authentication.

## 📄 License

This project is licensed under the MIT License - see the `LICENSE` file for details.
