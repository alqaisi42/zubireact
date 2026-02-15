"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { DataTable } from "@/presentation/components/DataTable";
import { SearchableSelect } from "@/presentation/components/SearchableSelect";
import { MultiSelect } from "@/presentation/components/MultiSelect";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type {
  AttorneyOption,
  ClientOption,
  MatterOption,
} from "@/application/usecases/ratings";
import type {
  TimeSheetStatusOption,
  BillingStatusOption,
} from "@/application/usecases/timesheets";
import type {
  TimesheetReportRow,
  ReportSummary,
  InvoiceRow,
} from "@/application/usecases/reports";

type TableRow = {
  id: number;
  timeSheetDate: string;
  clientName: string;
  matterName: string;
  attorney: string;
  rating: number;
  timeDuration: number;
  comments: string;
  billingStatus: string;
  actions?: string;
  saveDiscard?: string;
  total?: number;
};

const columns = [
  { key: "timeSheetDate", label: "TimeSheetDate", type: "text" as const, sortable: true },
  { key: "clientName", label: "ClientName", type: "text" as const },
  { key: "matterName", label: "MatterName", type: "text" as const },
  { key: "attorney", label: "Attorney", type: "text" as const },
  { key: "rating", label: "Rating", type: "number" as const },
  { key: "timeDuration", label: "TimeDuration", type: "number" as const },
  { key: "comments", label: "Comments", type: "text" as const },
  { key: "id", label: "ID", type: "number" as const },
  { key: "actions", label: "Actions", type: "action" as const, exportable: false },
  { key: "saveDiscard", label: "Save / Discard", type: "action" as const, exportable: false },
  { key: "billingStatus", label: "BillingStatus", type: "text" as const },
] as const;

// Helper function to convert amount to words
function convertAmountToWords(amount: number): string {
  const ones = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const tens = [
    "",
    "",
    "Twenty",
    "Thirty",
    "Forty",
    "Fifty",
    "Sixty",
    "Seventy",
    "Eighty",
    "Ninety",
  ];

  function convertHundreds(n: number): string {
    if (n < 20) return ones[n];
    if (n < 100)
      return (
        tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : "")
      );
    return (
      ones[Math.floor(n / 100)] +
      " Hundred" +
      (n % 100 ? " " + convertHundreds(n % 100) : "")
    );
  }

  function convertThousands(n: number): string {
    if (n < 1000) return convertHundreds(n);
    return (
      convertHundreds(Math.floor(n / 1000)) +
      " Thousand" +
      (n % 1000 ? " " + convertHundreds(n % 1000) : "")
    );
  }

  const [dollarsStr, centsStr] = amount.toFixed(2).split(".");
  const dollars = parseInt(dollarsStr, 10);
  const cents = parseInt(centsStr, 10);
  const dollarWords = convertThousands(dollars);
  // Ensure cents are always 2 digits (pad with 0 if needed)
  const formattedCents = centsStr.padStart(2, "0");
  return `U.S. Dollars ${dollarWords || "Zero"} & ${formattedCents}/100.`;
}

export default function ReportsPage() {
  const router = useRouter();
  const [reportRows, setReportRows] = useState<TimesheetReportRow[]>([]);
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [attorneys, setAttorneys] = useState<AttorneyOption[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [matters, setMatters] = useState<MatterOption[]>([]);
  const [timeSheetStatuses, setTimeSheetStatuses] = useState<TimeSheetStatusOption[]>([]);
  const [billingStatuses, setBillingStatuses] = useState<BillingStatusOption[]>([]);

  // Filters
  const [selectedAttorney, setSelectedAttorney] = useState<string>("");
  const [selectedClients, setSelectedClients] = useState<(string | number)[]>([]);
  const [selectedMatters, setSelectedMatters] = useState<(string | number)[]>([]);
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [fullPeriod, setFullPeriod] = useState<boolean>(true);
  const [selectedBillingStatus, setSelectedBillingStatus] = useState<string>("");
  const [selectedTimeSheetStatus, setSelectedTimeSheetStatus] = useState<string>("");

  // Invoice fields
  const [invoiceNumber, setInvoiceNumber] = useState<string>("");
  const [fileNumber, setFileNumber] = useState<string>("");
  const [reField, setReField] = useState<string>("");
  const [invoiceTotalDuration, setInvoiceTotalDuration] = useState<number>(0);
  const [invoiceTotalCost, setInvoiceTotalCost] = useState<number>(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showInvoices, setShowInvoices] = useState(false);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [invoicesLoading, setInvoicesLoading] = useState(false);
  const [showBreakdownTable, setShowBreakdownTable] = useState(false);
  const [showPrintedInvoices, setShowPrintedInvoices] = useState(false);
  const [activeTab, setActiveTab] = useState<string>("");
  const [editingRows, setEditingRows] = useState<Set<number>>(new Set());
  const [billingStatusChanges, setBillingStatusChanges] = useState<Record<number, string>>({});
  const [originalBillingStatuses, setOriginalBillingStatuses] = useState<Record<number, string>>({});
  const [invoicePrinted, setInvoicePrinted] = useState(false);
  const [sortDateDirection, setSortDateDirection] = useState<"asc" | "desc">("desc");

  async function loadOptions() {
    try {
      const [attorneysRes, clientsRes, statusesRes, billingRes] = await Promise.all([
        fetch("/api/ratings?type=attorneys"),
        fetch("/api/ratings?type=clients"),
        fetch("/api/timesheets?type=timeSheetStatuses"),
        fetch("/api/timesheets?type=billingStatuses"),
      ]);

      const attorneysData = await attorneysRes.json();
      const clientsData = await clientsRes.json();
      const statusesData = await statusesRes.json();
      const billingData = await billingRes.json();

      if (attorneysRes.ok) setAttorneys(attorneysData.attorneys);
      if (clientsRes.ok) setClients(clientsData.clients);
      if (statusesRes.ok) setTimeSheetStatuses(statusesData.timeSheetStatuses || []);
      if (billingRes.ok) setBillingStatuses(billingData.billingStatuses || []);
    } catch (err) {
      console.error("Failed to load options", err);
    }
  }

  async function loadMatters(clientIds?: number[]) {
    try {
      if (clientIds && clientIds.length > 0) {
        // Load matters for selected clients
        const allMatters: MatterOption[] = [];
        for (const clientId of clientIds) {
          const res = await fetch(`/api/ratings?type=matters&clientId=${clientId}`);
          const data = await res.json();
          if (res.ok && data.matters) {
            allMatters.push(...data.matters);
          }
        }
        // Remove duplicates
        const uniqueMatters = Array.from(
          new Map(allMatters.map((m) => [m.code, m])).values()
        );
        setMatters(uniqueMatters);
      } else {
        const res = await fetch("/api/ratings?type=matters");
        const data = await res.json();
        if (res.ok) setMatters(data.matters || []);
      }
    } catch (err) {
      console.error("Failed to load matters", err);
    }
  }

  async function loadReport() {
    try {
      setLoading(true);
      setError(null);
      // Reset invoice printed state when loading new report
      setInvoicePrinted(false);

      const params = new URLSearchParams();
      if (selectedAttorney) params.append("usersList", selectedAttorney);
      if (selectedClients.length > 0) {
        params.append("clientsList", selectedClients.join(","));
      }
      if (selectedMatters.length > 0) {
        params.append("mattersList", selectedMatters.join(","));
      }
      if (!fullPeriod) {
        if (dateFrom) params.append("dateFrom", dateFrom);
        if (dateTo) params.append("dateTo", dateTo);
      }
      params.append("fullPeriod", fullPeriod ? "true" : "false");
      if (selectedBillingStatus) {
        params.append("billingStatus", selectedBillingStatus);
      }
      if (selectedTimeSheetStatus) {
        params.append("timeSheetStatus", selectedTimeSheetStatus);
      }

      // Load report data
      const reportRes = await fetch(`/api/reports?${params.toString()}`);
      const reportData = await reportRes.json();

      if (!reportRes.ok) {
        throw new Error(reportData?.error || "Failed to load report");
      }

      setReportRows(reportData.report || []);

      // Load summary
      params.append("type", "summary");
      const summaryRes = await fetch(`/api/reports?${params.toString()}`);
      const summaryData = await summaryRes.json();

      if (summaryRes.ok) {
        setSummary(summaryData.summary);
      }
    } catch (err: any) {
      setError(err?.message || "Unexpected error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOptions();
  }, []);

  useEffect(() => {
    if (selectedClients.length > 0) {
      loadMatters(selectedClients.map(Number));
    } else {
      loadMatters();
    }
  }, [selectedClients]);

  const rows: TableRow[] = useMemo(() => {
    const sorted = [...reportRows].sort((a, b) => {
      const tA = a.timeSheetDate ? new Date(a.timeSheetDate).getTime() : 0;
      const tB = b.timeSheetDate ? new Date(b.timeSheetDate).getTime() : 0;
      return sortDateDirection === "asc" ? tA - tB : tB - tA;
    });
    return sorted.map((row) => {
      const total = (row.rating || 0) * (row.timeDuration || 0);
      return {
        id: row.id,
        timeSheetDate: row.timeSheetDate
          ? new Date(row.timeSheetDate).toLocaleDateString("en-GB")
          : "",
        clientName: row.clientName,
        matterName: row.matterName,
        attorney: row.displayName,
        rating: row.rating,
        timeDuration: row.timeDuration,
        comments: row.comments,
        billingStatus: billingStatusChanges[row.id] !== undefined 
          ? billingStatusChanges[row.id] 
          : row.billingStatus || "",
        total: total,
      };
    });
  }, [reportRows, billingStatusChanges, sortDateDirection]);

  // Filtered rows for "View Invoices" tab - exclude rows where billing status is "Billed"
  const filteredRowsForInvoices: TableRow[] = useMemo(() => {
    return rows.filter((row) => {
      const status = row.billingStatus || "";
      const statusLower = status.toLowerCase();
      // Exclude rows where status is "Billed" (but include "Not Billed" or "Unbilled")
      return !(statusLower.includes("billed") && 
               !statusLower.includes("not") && 
               !statusLower.includes("un"));
    });
  }, [rows]);

  // Recalculate invoice totals when filtered rows change and "View Invoices" tab is active
  useEffect(() => {
    if (showInvoices && activeTab === "view" && filteredRowsForInvoices.length > 0) {
      const calculatedTotalDuration = filteredRowsForInvoices.reduce((sum, row) => sum + (row.timeDuration || 0), 0);
      const calculatedTotalCost = filteredRowsForInvoices.reduce((sum, row) => sum + ((row.rating || 0) * (row.timeDuration || 0)), 0);
      
      setInvoiceTotalDuration(calculatedTotalDuration);
      setInvoiceTotalCost(calculatedTotalCost);
    }
  }, [filteredRowsForInvoices, showInvoices, activeTab]);

  // Helper function to check if billing status is "Billed"
  const isBilled = (status: string): boolean => {
    if (!status) return false;
    const statusLower = status.toLowerCase().trim();
    return statusLower.includes("billed") && 
           !statusLower.includes("not") &&
           !statusLower.includes("un");
  };

  // Check if all records are "Billed"
  const allRecordsBilled = useMemo(() => {
    if (reportRows.length === 0) return false;
    return reportRows.every((row) => {
      const status = billingStatusChanges[row.id] !== undefined 
        ? billingStatusChanges[row.id] 
        : row.billingStatus || "";
      return isBilled(status);
    });
  }, [reportRows, billingStatusChanges]);

  const totalDuration = summary?.totalDuration || 0;
  const totalCost = summary?.totalAmount || 0;

  // Check if at least one filter is selected
  const hasFilter = useMemo(() => {
    return (
      selectedAttorney !== "" ||
      selectedClients.length > 0 ||
      selectedMatters.length > 0 ||
      selectedBillingStatus !== "" ||
      selectedTimeSheetStatus !== "" ||
      (!fullPeriod && (dateFrom !== "" || dateTo !== ""))
    );
  }, [
    selectedAttorney,
    selectedClients,
    selectedMatters,
    selectedBillingStatus,
    selectedTimeSheetStatus,
    fullPeriod,
    dateFrom,
    dateTo,
  ]);

  // Get unique client names for invoice
  const clientNames = useMemo(() => {
    const uniqueClients = Array.from(
      new Set(reportRows.map((r) => r.clientName).filter(Boolean))
    );
    return uniqueClients.join(", ");
  }, [reportRows]);

  // Get matter code for invoice
  const matterCode = useMemo(() => {
    if (reportRows.length > 0) {
      return reportRows[0].matterCode || "";
    }
    return "";
  }, [reportRows]);

  // Get matter name for invoice
  const matterName = useMemo(() => {
    if (reportRows.length > 0) {
      return reportRows[0].matterName || "";
    }
    return "";
  }, [reportRows]);

  async function handlePrintedInvoice() {
    // Show printed invoices table only, hide all other tables
    await loadInvoices();
    setShowPrintedInvoices(true);
    setShowInvoices(false);
    setShowBreakdownTable(false);
    setActiveTab("printed");
  }

  async function generateInvoicePDF() {
    const cost = invoiceTotalCost || totalCost; // Use invoiceTotalCost if set, otherwise totalCost
    try {
      // Create PDF document
      const doc = new jsPDF("p", "pt", "a4");
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const leftMargin = 40;
      let currentY = 40;

      // Add logo in top right - maintain aspect ratio
      const logoUrl =
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQT1HMG_DmBNIESLwXHdz6xlxrsge8z-PNXaw&s";
      try {
        const logoBase64 = await imageToBase64(logoUrl);
        if (logoBase64) {
          // Create an image element to get actual dimensions
          const img = document.createElement("img");
          img.src = logoBase64;
          
          await new Promise<void>((resolve, reject) => {
            img.onload = () => {
              // Calculate dimensions maintaining aspect ratio
              const maxWidth = 100;
              const maxHeight = 60;
              let logoWidth = img.naturalWidth;
              let logoHeight = img.naturalHeight;
              
              // Scale down if needed while maintaining aspect ratio
              const widthRatio = maxWidth / logoWidth;
              const heightRatio = maxHeight / logoHeight;
              const ratio = Math.min(widthRatio, heightRatio, 1); // Don't scale up
              
              logoWidth = logoWidth * ratio;
              logoHeight = logoHeight * ratio;
              
              const xPosition = pageWidth - logoWidth - leftMargin;
              const logoY = currentY;
              doc.addImage(logoBase64, "PNG", xPosition, logoY, logoWidth, logoHeight);
              resolve();
            };
            img.onerror = reject;
          });
        }
      } catch (error) {
        console.error("Error loading logo:", error);
        // Fallback to fixed size if image loading fails
        try {
          const logoBase64 = await imageToBase64(logoUrl);
          if (logoBase64) {
            doc.addImage(logoBase64, "PNG", pageWidth - 100 - leftMargin, currentY, 100, 60);
          }
        } catch (fallbackError) {
          console.error("Fallback logo loading also failed:", fallbackError);
        }
      }

      // Title: "Note of Professional Charges" (centered, bold, with underline) - below logo
      currentY = 100; // Position title below logo
      doc.setFontSize(11);
      doc.setFont("Helvetica", "bold");
      const title = "Note of Professional Charges";
      const titleWidth = doc.getTextWidth(title);
      const titleX = (pageWidth - titleWidth) / 2;
      doc.text(title, titleX, currentY);
      // Underline
      doc.setLineWidth(0.5);
      doc.line(titleX, currentY + 3, titleX + titleWidth, currentY + 3);

      // Client Details Section
      currentY = 130;
      doc.setFontSize(11);
      const midX = 150;

      const clientDetails = [
        {
          label: "Client:",
          value: clientNames || reportRows[0]?.clientName || "-",
        },
        {
          label: "File No.:",
          value: fileNumber || reportRows[0]?.matterCode || "-",
        },
        {
          label: "Invoice No.:",
          value: invoiceNumber || "-",
        },
        {
          label: "Re:",
          value: reField || reportRows[0]?.matterName || "-",
        },
        {
          label: "Date:",
          value: new Date().toLocaleDateString("en-GB"),
        },
      ];

      clientDetails.forEach((item, i) => {
        doc.setFont("Helvetica", "bold");
        doc.text(item.label, leftMargin, currentY + i * 20);
        doc.setFont("Helvetica", "normal");
        doc.text(item.value || "-", midX, currentY + i * 20);
      });

      // Charges Summary Table
      currentY = currentY + clientDetails.length * 20 + 20;
      const tableStartY = currentY;

      // Table headers
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(11);
      const headerHeight = 20;
      const col1Width = 350;
      const col2Width = 200; // Increased width to accommodate "Amount in U.S. Dollars"
      const tableWidth = col1Width + col2Width;
      const tableStartX = (pageWidth - tableWidth) / 2;
      const padding = 8;

      // Header row (light gray background)
      doc.setFillColor(230, 230, 230);
      doc.rect(tableStartX, currentY, tableWidth, headerHeight, "F");
      doc.setDrawColor(0, 0, 0);
      doc.rect(tableStartX, currentY, tableWidth, headerHeight);

      // Header text (centered within each column)
      const descHeaderText = "Description";
      const descHeaderWidth = doc.getTextWidth(descHeaderText);
      const descHeaderX = tableStartX + (col1Width - descHeaderWidth) / 2;
      doc.text(descHeaderText, descHeaderX, currentY + 14);
      
      // Split "Amount in U.S. Dollars" if needed to fit in column
      const amountHeaderText = "Amount in U.S. Dollars";
      const amountHeaderLines = doc.splitTextToSize(amountHeaderText, col2Width - padding * 2);
      const amountHeaderWidth = doc.getTextWidth(amountHeaderLines[0]);
      const amountHeaderX = tableStartX + col1Width + (col2Width - amountHeaderWidth) / 2;
      const amountHeaderY = currentY + (amountHeaderLines.length === 1 ? 14 : 10);
      doc.text(amountHeaderLines, amountHeaderX, amountHeaderY);

      // Draw vertical line
      doc.line(
        tableStartX + col1Width,
        currentY,
        tableStartX + col1Width,
        currentY + headerHeight
      );

      // Body row
      currentY += headerHeight;
      doc.setFont("Helvetica", "normal");
      const bodyHeight = 20;
      doc.rect(tableStartX, currentY, tableWidth, bodyHeight);
      doc.line(
        tableStartX + col1Width,
        currentY,
        tableStartX + col1Width,
        currentY + bodyHeight
      );

      // Description text (left-aligned with padding)
      const descText = "Professional Charges (as per attached breakdown)";
      const descLines = doc.splitTextToSize(descText, col1Width - padding * 2);
      doc.text(descLines, tableStartX + padding, currentY + 14);
      
      // Amount text (right-aligned within second column)
      const bodyAmountText = cost.toFixed(2);
      const bodyAmountWidth = doc.getTextWidth(bodyAmountText);
      const bodyAmountX = tableStartX + col1Width + col2Width - padding - bodyAmountWidth;
      doc.text(bodyAmountText, bodyAmountX, currentY + 14);

      // Total row (darker gray background)
      currentY += bodyHeight;
      doc.setFillColor(180, 180, 180);
      doc.rect(tableStartX, currentY, tableWidth, headerHeight, "F");
      doc.setDrawColor(0, 0, 0);
      doc.rect(tableStartX, currentY, tableWidth, headerHeight);
      doc.line(
        tableStartX + col1Width,
        currentY,
        tableStartX + col1Width,
        currentY + headerHeight
      );

      doc.setFont("Helvetica", "bold");
      doc.text("Total", tableStartX + padding, currentY + 14);
      const totalAmountText = cost.toFixed(2);
      const totalAmountWidth = doc.getTextWidth(totalAmountText);
      const totalAmountX = tableStartX + col1Width + col2Width - padding - totalAmountWidth;
      doc.text(totalAmountText, totalAmountX, currentY + 14);

      // Total Amount Due in Words
      currentY = currentY + headerHeight + 30;
      doc.setFont("Times New Roman", "bold");
      doc.setFontSize(14);
      const amountInWords = convertAmountToWords(cost);
      doc.text("Total Amount Due:", leftMargin, currentY);
      doc.setFont("Times New Roman", "normal");
      // Split long text to prevent overflow
      const amountLines = doc.splitTextToSize(amountInWords, pageWidth - leftMargin - 150 - 40);
      doc.text(amountLines, leftMargin + 150, currentY);

      // Method of Payment Section
      currentY += 40;
      doc.setFont("Times New Roman", "bold");
      doc.setFontSize(14);
      doc.text("Method of Payment:", leftMargin, currentY);

      currentY += 20;
      doc.setFont("Times New Roman", "normal");
      doc.setFontSize(14);
      const paymentText = [
        "Kindly arrange for the transfer of the amount to our bank account with the Capital",
        "Bank of Jordan with the following particulars:",
        "",
        "ACCOUNT NAME: ALI SHARIF ZU'BI ADVOCATES & LEGAL CONSULTANTS",
        "ACCOUNT NO.: 0123/012432/00",
        "CAPITAL BANK OF JORDAN",
        "SWIFT CODE : EFBKJOAM",
        "",
        "                 CORRESPONDING BANK:",
        "                 BANK OF NEW YORK",
        "                 HEAD OFFICE",
        "                 48 WALL STREET",
        "                 NEW YORK, NEW YORK 10286",
        "                 ACC. NO. 890031305",
        "                 SWIFT CODE: IRVTUS3N",
        "                 ABA No. 021000018",
        "",
        "(PLEASE INSERT COMPANY NAME AND INVOICE NUMBER FOR IDENTIFICATION PURPOSES)",
      ];

      const boldLines = new Set([
        "ACCOUNT NAME: ALI SHARIF ZU'BI ADVOCATES & LEGAL CONSULTANTS",
        "ACCOUNT NO.: 0123/012432/00",
        "CAPITAL BANK OF JORDAN",
        "SWIFT CODE : EFBKJOAM",
        "                 CORRESPONDING BANK:",
        "(PLEASE INSERT COMPANY NAME AND INVOICE NUMBER FOR IDENTIFICATION PURPOSES)",
      ]);

      const lineSpacing = 18;
      const maxTextWidth = pageWidth - leftMargin - 40; // Leave margin on right
      paymentText.forEach((line) => {
        if (currentY > pageHeight - 40) {
          doc.addPage();
          currentY = 40;
        }

        const isBold = boldLines.has(line.trim());
        doc.setFont("Times New Roman", isBold ? "bold" : "normal");
        // Split long lines to prevent text cutoff
        const textLines = doc.splitTextToSize(line, maxTextWidth);
        textLines.forEach((textLine: string, index: number) => {
          if (currentY > pageHeight - 40) {
            doc.addPage();
            currentY = 40;
          }
          doc.text(textLine, leftMargin, currentY);
          if (index < textLines.length - 1) {
            currentY += lineSpacing;
          }
        });
        currentY += lineSpacing;
      });

      // Save PDF
      doc.save(`Invoice_${invoiceNumber}.pdf`);
      alert("Invoice PDF generated successfully!");
    } catch (error: any) {
      console.error("Error generating invoice PDF:", error);
      alert(`Error generating PDF: ${error?.message || "Unknown error"}`);
    }
  }

  async function loadInvoices() {
    try {
      setInvoicesLoading(true);
      setError(null);

      const res = await fetch("/api/reports?type=invoices");
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.error || "Failed to load invoices");
      }

      setInvoices(data.invoices || []);
      setShowInvoices(true);
    } catch (err: any) {
      setError(err?.message || "Failed to load invoices");
    } finally {
      setInvoicesLoading(false);
    }
  }

  async function handleViewInvoices() {
    // Load report data if not already loaded
    if (reportRows.length === 0) {
      if (!hasFilter) {
        alert("Please select at least one filter first");
        return;
      }
      await loadReport();
    }
    
    // Filter out rows where billing status is "Billed" (but include "Not Billed" or "Unbilled")
    const filteredReportRows = reportRows.filter((row) => {
      const status = billingStatusChanges[row.id] !== undefined 
        ? billingStatusChanges[row.id] 
        : row.billingStatus || "";
      const statusLower = status.toLowerCase();
      // Exclude rows where status is "Billed" (but include "Not Billed" or "Unbilled")
      return !(statusLower.includes("billed") && 
               !statusLower.includes("not") && 
               !statusLower.includes("un"));
    });
    
    // Calculate totals from filtered reportRows (excluding "Billed" rows)
    const calculatedTotalDuration = filteredReportRows.reduce((sum, row) => sum + (row.timeDuration || 0), 0);
    const calculatedTotalCost = filteredReportRows.reduce((sum, row) => sum + ((row.rating || 0) * (row.timeDuration || 0)), 0);
    
    // Initialize invoice totals from calculated values or summary
    setInvoiceTotalDuration(calculatedTotalDuration || summary?.totalDuration || 0);
    setInvoiceTotalCost(calculatedTotalCost || summary?.totalAmount || 0);
    
    // Check if all filtered records are "Billed" and disable print button accordingly
    const allBilled = filteredReportRows.length > 0 && filteredReportRows.every((row) => {
      const status = billingStatusChanges[row.id] !== undefined 
        ? billingStatusChanges[row.id] 
        : row.billingStatus || "";
      return status.toLowerCase().includes("billed") && 
             !status.toLowerCase().includes("not") &&
             !status.toLowerCase().includes("un");
    });
    setInvoicePrinted(allBilled);
    
    // Show invoices table and invoice section, hide all other tables
    await loadInvoices();
    setShowInvoices(true);
    setShowBreakdownTable(false);
    setShowPrintedInvoices(false);
    setActiveTab("view");
  }

  async function handlePrintInvoice() {
    if (!invoiceNumber.trim()) {
      alert("Please enter an invoice number");
      return;
    }

    try {
      // Filter out rows where billing status is "Billed" (but include "Not Billed" or "Unbilled")
      const filteredReportRows = reportRows.filter((row) => {
        const status = billingStatusChanges[row.id] !== undefined 
          ? billingStatusChanges[row.id] 
          : row.billingStatus || "";
        const statusLower = status.toLowerCase();
        // Exclude rows where status is "Billed" (but include "Not Billed" or "Unbilled")
        return !(statusLower.includes("billed") && 
                 !statusLower.includes("not") && 
                 !statusLower.includes("un"));
      });

      if (filteredReportRows.length === 0) {
        alert("No timesheets available to invoice (all are already billed)");
        return;
      }

      // Check for duplicate invoice
      const checkRes = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "checkDuplicate",
          invoiceNumber: invoiceNumber.trim(),
          invoiceDate: new Date().toISOString(),
          invoiceMatterId: filteredReportRows[0]?.matterId || 0,
          invoiceClientId: filteredReportRows[0]?.clientId || 0,
          timesheetIds: filteredReportRows.map((r) => r.id),
        }),
      });

      const checkData = await checkRes.json();
      if (checkData.isDuplicate) {
        alert("Duplicate invoice detected. Please use a different invoice number.");
        return;
      }

      // Add invoice to database
      const addRes = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "addInvoice",
          invoiceNumber: invoiceNumber.trim(),
          invoiceDate: new Date().toISOString(),
          invoiceMatterId: filteredReportRows[0]?.matterId || 0,
          invoiceClientId: filteredReportRows[0]?.clientId || 0,
          timesheetIds: filteredReportRows.map((r) => r.id),
          totalAmount: invoiceTotalCost,
        }),
      });

      if (!addRes.ok) {
        const errorData = await addRes.json();
        throw new Error(errorData?.error || "Failed to add invoice");
      }

      // Generate PDF
      await generateInvoicePDF();

      // After successful PDF generation, update all filtered records to "Billed" and "Close"
      // Find "Billed" status - look for status that contains "billed" but not "not" or "un"
      const billedStatus = billingStatuses.find(
        (status) => {
          const labelLower = status.label.toLowerCase().trim();
          // Match "billed" but exclude "not billed", "unbilled", etc.
          const hasBilled = labelLower.includes("billed");
          const hasNot = labelLower.includes("not");
          const hasUn = labelLower.includes("un");
          return hasBilled && !hasNot && !hasUn;
        }
      ) || billingStatuses.find(
        // Fallback: look for exact match "billed" (case insensitive)
        (status) => status.label.toLowerCase().trim() === "billed"
      );

      const closeStatus = timeSheetStatuses.find(
        (status) => status.label.toLowerCase().includes("close")
      );

      // Debug logging
      console.log("Billing statuses available:", billingStatuses);
      console.log("Found billed status:", billedStatus);
      console.log("Found close status:", closeStatus);

      if (!billedStatus) {
        console.warn("Billed status not found, skipping billing status update");
        console.warn("Available billing statuses:", billingStatuses.map(s => s.label));
      } else if (!closeStatus) {
        console.warn("Close status not found, skipping timesheet status update");
        console.warn("Available timesheet statuses:", timeSheetStatuses.map(s => s.label));
      } else {
        // Update all filtered timesheet records to "Billed" and "Close"
        const updatePromises = filteredReportRows.map(async (row) => {
          try {
            // Get the actual userId from the timesheet data
            const timesheetRes = await fetch(`/api/timesheets/${row.id}`);
            if (!timesheetRes.ok) {
              throw new Error("Failed to fetch timesheet data");
            }
            const timesheetData = await timesheetRes.json();
            const userId = timesheetData.timesheet?.userId || timesheetData.timesheet?.usersId;

            if (!userId) {
              console.warn(`User ID not found for timesheet ${row.id}`);
              return;
            }

            // Update timesheet billing status to "Billed" and timesheet status to "Close"
            const billingStatusIdValue = Number(billedStatus.value);
            const timeSheetStatusIdValue = Number(closeStatus.value);

            if (!billingStatusIdValue || isNaN(billingStatusIdValue)) {
              throw new Error(`Invalid billing status ID: ${billedStatus.value}`);
            }
            if (!timeSheetStatusIdValue || isNaN(timeSheetStatusIdValue)) {
              throw new Error(`Invalid timesheet status ID: ${closeStatus.value}`);
            }

            const updateBody = {
              date: row.timeSheetDate instanceof Date 
                ? row.timeSheetDate.toISOString().slice(0, 16)
                : new Date(row.timeSheetDate).toISOString().slice(0, 16),
              userId: userId,
              clientId: row.clientId,
              matterId: row.matterId,
              activityId: row.activityId || 1,
              timeDuration: row.timeDuration,
              hours: row.timeSheetHours,
              cost: row.timeSheetCost,
              timeSheetStatusId: timeSheetStatusIdValue,
              comments: row.comments,
              active: row.timeSheetIsActive,
              billingStatusId: billingStatusIdValue,
            };

            console.log(`Updating timesheet ${row.id}:`, {
              billingStatusId: billingStatusIdValue,
              billingStatusLabel: billedStatus.label,
              timeSheetStatusId: timeSheetStatusIdValue,
              timeSheetStatusLabel: closeStatus.label,
              updateBody
            });

            const res = await fetch(`/api/timesheets/${row.id}`, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(updateBody),
            });

            if (!res.ok) {
              const errorData = await res.json();
              console.error(`Failed to update timesheet ${row.id}:`, errorData);
              throw new Error(errorData?.error || "Failed to update billing status and timesheet status");
            }

            console.log(`Successfully updated timesheet ${row.id}`);
          } catch (error: any) {
            console.error(`Error updating billing status and timesheet status for timesheet ${row.id}:`, error);
            // Continue with other updates even if one fails
          }
        });

        await Promise.all(updatePromises);
        
        // Clear billing status changes since we've updated the database
        setBillingStatusChanges({});
        setOriginalBillingStatuses({});
        setEditingRows(new Set());
        
        // Reload report data to reflect updated billing statuses and timesheet statuses
        // This will automatically refresh both "Breakdown of Professional Charges" and "View Invoices" tables
        await loadReport();
        
        // Note: Invoice totals will be automatically recalculated by the useEffect hook
        // that watches filteredRowsForInvoices when "View Invoices" tab is active
      }

      // Disable print button after successful generation
      setInvoicePrinted(true);
    } catch (error: any) {
      console.error("Error handling print invoice:", error);
      alert(`Error: ${error?.message || "Unknown error"}`);
    }
  }

  // Convert image URL to base64
  async function imageToBase64(url: string): Promise<string> {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64 = reader.result as string;
          resolve(base64);
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch (error) {
      console.error("Error converting image to base64:", error);
      return "";
    }
  }

  async function handleGeneratedReport() {
    // Load data if not already loaded
    if (reportRows.length === 0) {
      if (!hasFilter) {
        alert("Please select at least one filter first");
        return;
      }
      await loadReport();
    }

    // Show breakdown table and hide all other tables
    setShowBreakdownTable(true);
    setShowInvoices(false);
    setShowPrintedInvoices(false);
    setActiveTab("generated");
  }

  async function generateBreakdownPDF() {
    if (reportRows.length === 0) {
      alert("Please load report data first");
      return;
    }

    try {
      // Create PDF document
      const doc = new jsPDF("p", "pt", "a4");
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const leftMargin = 40;
      let currentY = 40;

      // Add logo in top left - maintain aspect ratio
      const logoUrl =
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQT1HMG_DmBNIESLwXHdz6xlxrsge8z-PNXaw&s";
      let logoHeight = 80; // Default height for fallback
      try {
        const logoBase64 = await imageToBase64(logoUrl);
        if (logoBase64) {
          // Create an image element to get actual dimensions
          const img = document.createElement("img");
          img.src = logoBase64;
          
          await new Promise<void>((resolve, reject) => {
            img.onload = () => {
              // Calculate dimensions maintaining aspect ratio - increased size
              const maxWidth = 120;
              const maxHeight = 80;
              let logoWidth = img.naturalWidth;
              let calculatedLogoHeight = img.naturalHeight;
              
              // Scale down if needed while maintaining aspect ratio
              const widthRatio = maxWidth / logoWidth;
              const heightRatio = maxHeight / calculatedLogoHeight;
              const ratio = Math.min(widthRatio, heightRatio, 1); // Don't scale up
              
              logoWidth = logoWidth * ratio;
              calculatedLogoHeight = calculatedLogoHeight * ratio;
              logoHeight = calculatedLogoHeight; // Store for title positioning
              
              doc.addImage(logoBase64, "PNG", leftMargin, currentY, logoWidth, calculatedLogoHeight);
              resolve();
            };
            img.onerror = reject;
          });
        }
      } catch (error) {
        console.error("Error loading logo:", error);
        // Fallback to fixed size if image loading fails - increased size
        try {
          const logoBase64 = await imageToBase64(logoUrl);
          if (logoBase64) {
            doc.addImage(logoBase64, "PNG", leftMargin, currentY, 120, 80);
            logoHeight = 80;
          }
        } catch (fallbackError) {
          console.error("Fallback logo loading also failed:", fallbackError);
        }
      }

      // Title: "Breakdown of Professional Charges" (centered, bold, with underline)
      // Position title two rows below logo (logo ends at currentY + logoHeight, add ~50pt for two rows)
      currentY = currentY + logoHeight + 50;
      doc.setFontSize(11);
      doc.setFont("Times", "bold");
      const title = "Breakdown of Professional Charges";
      const titleWidth = doc.getTextWidth(title);
      const titleX = (pageWidth - titleWidth) / 2;
      doc.text(title, titleX, currentY);
      // Underline
      doc.setLineWidth(0.5);
      doc.line(titleX, currentY + 3, titleX + titleWidth, currentY + 3);

      // Calculate table width first to center both labels and table
      const headers = ["Date", "Description", "Lawyer", "Rate in $", "Hours", "Total"];
      // Reduced widths for Description (180->120) and Lawyer (110->80) columns
      const colWidths = [80, 120, 80, 70, 50, 70];
      const padding = 8;
      const totalWidth = colWidths.reduce((a, b) => a + b, 0);
      // Center table horizontally
      const startX = (pageWidth - totalWidth) / 2;

      // Client Info (Titles bold, values normal) - positioned below title with spacing, centered
      currentY = currentY + 40; // Space after title (increased by 10pt for extra line)
      doc.setFontSize(10); // Reduced font size
      
      // Calculate the longest line width to center all labels
      doc.setFont("Times", "bold");
      const clientLabelWidth = doc.getTextWidth("Client :");
      const matterLabelWidth = doc.getTextWidth("Matter :");
      const matterNoLabelWidth = doc.getTextWidth("Matter No. :");
      const maxLabelWidth = Math.max(clientLabelWidth, matterLabelWidth, matterNoLabelWidth);
      
      // Calculate text positions to align with table (centered)
      const labelStartX = startX; // Align labels with table start
      const valueOffset = maxLabelWidth + 20; // Space between label and value
      
      doc.setFont("Times", "bold");
      doc.text("Client :", labelStartX, currentY);
      doc.setFont("Times", "normal");
      doc.text(
        `${reportRows[0]?.clientName || "-"}`,
        labelStartX + valueOffset,
        currentY
      );

      currentY = currentY + 15; // Next line - reduced spacing
      doc.setFont("Times", "bold");
      doc.text("Matter :", labelStartX, currentY);
      doc.setFont("Times", "normal");
      doc.text(
        `${reportRows[0]?.matterName || "-"}`,
        labelStartX + valueOffset,
        currentY
      );

      currentY = currentY + 15; // Next line - reduced spacing
      doc.setFont("Times", "bold");
      doc.text("Matter No. :", labelStartX, currentY);
      doc.setFont("Times", "normal");
      doc.text(
        `${reportRows[0]?.matterCode || "-"}`,
        labelStartX + valueOffset,
        currentY
      );

      // Table headers - positioned below client info with spacing, centered
      currentY = currentY + 30; // Space after client info

      // Draw header row with thick borders
      doc.setFont("Times", "bold");
      doc.setFontSize(10); // Reduced font size
      const headerRowHeight = 20;
      
      // Draw outer border for header row (thick)
      doc.setDrawColor(0, 0, 0); // Black
      doc.setLineWidth(2); // Thick outer border
      doc.rect(startX, currentY, totalWidth, headerRowHeight);
      
      // Draw internal borders between columns (thin)
      doc.setLineWidth(1); // Thin internal borders
      let x = startX;
      headers.forEach((h, i) => {
        if (i > 0) {
          doc.line(x, currentY, x, currentY + headerRowHeight);
        }
        x += colWidths[i];
      });
      
      // Draw header text: Date, Rate in $, Hours, Total = center horizontal + vertical; others as is
      const lineHeight = 12;
      const centerCols = new Set([0, 3, 4, 5]);
      x = startX;
      headers.forEach((h, i) => {
        const headerLines = doc.splitTextToSize(h, colWidths[i] - padding * 2);
        const lines = Array.isArray(headerLines) ? headerLines : [headerLines];
        const blockHeight = lines.length * lineHeight;
        const vertOffset = Math.max(0, (headerRowHeight - blockHeight) / 2);
        const cellCenterX = x + colWidths[i] / 2;
        lines.forEach((line: string, lineIdx: number) => {
          const y = currentY + vertOffset + lineHeight + lineIdx * lineHeight;
          if (centerCols.has(i)) doc.text(line, cellCenterX, y, { align: "center" });
          else doc.text(line, x + padding, y);
        });
        x += colWidths[i];
      });

      // Table rows
      currentY += 20;
      doc.setFont("Times", "normal");
      doc.setFontSize(10); // Reduced font size

      // Calculate total cost and total duration as sum of all row values
      let calculatedTotalCost = 0;
      let calculatedTotalDuration = 0;

      for (let row of reportRows) {
        // Check if we need a new page
        if (currentY > pageHeight - 80) {
          doc.addPage();
          currentY = 40;
        }

        const date = row.timeSheetDate
          ? new Date(row.timeSheetDate).toLocaleDateString("en-GB")
          : "";
        const desc = row.comments || "";
        const lawyer = row.displayName || "";
        const rate = Number(row.rating ?? 0);
        const hours = (row.timeDuration || 0);
        // Calculate total as rate * hours
        const cost = (rate * hours).toFixed(2);
        
        // Add to calculated totals
        calculatedTotalCost += rate * hours;
        calculatedTotalDuration += hours;

        const rowData = [date, desc, lawyer, rate.toFixed(2), hours.toFixed(2), cost];

        // Calculate height for wrapped text
        const lineHeights = rowData.map((cell, i) => {
          return doc.splitTextToSize(
            cell.toString(),
            colWidths[i] - padding * 2
          ).length;
        });

        const maxLines = Math.max(...lineHeights);
        const rowHeight = maxLines * 12 + padding;

        x = startX;
        rowData.forEach((cell, i) => {
          const lines = doc.splitTextToSize(
            cell.toString(),
            colWidths[i] - padding * 2
          );
          doc.rect(x, currentY, colWidths[i], rowHeight);
          const blockHeight = lines.length * 12;
          const vertOffset = Math.max(0, (rowHeight - blockHeight) / 2);
          const cellCenterX = x + colWidths[i] / 2;
          lines.forEach((line: string, lineIndex: number) => {
            const y = currentY + vertOffset + 12 + (lineIndex * 12);
            if (centerCols.has(i)) doc.text(line, cellCenterX, y, { align: "center" });
            else doc.text(line, x + padding, y);
          });
          x += colWidths[i];
        });

        currentY += rowHeight;
      }

      // Total row - positioned at bottom right of table
      if (currentY > pageHeight - 60) {
        doc.addPage();
        currentY = 40;
      }

      doc.setFont("Times", "bold");
      const totalRowHeight = 25;
      
      // Calculate positions for merged left cells, Hours and Total columns
      const mergedLeftWidth = colWidths.slice(0, 4).reduce((a, b) => a + b, 0); // Merge first 4 columns
      const hoursColStartX = startX + mergedLeftWidth;
      const totalColStartX = hoursColStartX + colWidths[4];

      // Draw total row with light grey background - only for Hours and Total columns
      doc.setFillColor(229, 229, 229); // Light grey #e5e5e5
      // Fill only Hours and Total columns (left merged cells stay white/empty - no borders)
      doc.rect(hoursColStartX, currentY, colWidths[4], totalRowHeight, "F");
      doc.rect(totalColStartX, currentY, colWidths[5], totalRowHeight, "F");

      // Draw borders for Hours and Total columns - "Total" cell (Hours column) has borders on all sides
      doc.setDrawColor(0, 0, 0); // Black
      doc.setLineWidth(2); // Thick outer border
      
      // Calculate width for Hours + Total columns only
      const hoursAndTotalWidth = colWidths[4] + colWidths[5];
      
      // Draw borders for "Total" cell (Hours column) - all four sides
      // Left border for Hours column (Total cell)
      doc.line(hoursColStartX, currentY, hoursColStartX, currentY + totalRowHeight);
      // Top border
      doc.line(hoursColStartX, currentY, hoursColStartX + hoursAndTotalWidth, currentY);
      // Right border (for Total value column)
      doc.line(hoursColStartX + hoursAndTotalWidth, currentY, hoursColStartX + hoursAndTotalWidth, currentY + totalRowHeight);
      // Bottom border
      doc.line(hoursColStartX, currentY + totalRowHeight, hoursColStartX + hoursAndTotalWidth, currentY + totalRowHeight);
      
      // Draw internal border between Hours and Total columns
      doc.setLineWidth(1); // Thin internal border
      doc.line(totalColStartX, currentY, totalColStartX, currentY + totalRowHeight);

      // "Total" label and value: center horizontal + vertical
      doc.setTextColor(0, 0, 0); // Black text
      const totalVertOffset = Math.max(0, (totalRowHeight - 12) / 2);
      doc.text("Total", hoursColStartX + colWidths[4] / 2, currentY + totalVertOffset + 12, { align: "center" });
      const totalText = calculatedTotalCost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      doc.text(totalText, totalColStartX + colWidths[5] / 2, currentY + totalVertOffset + 12, { align: "center" });

      // Save PDF
      doc.save("Breakdown_of_Professional_Charges.pdf");
    } catch (error: any) {
      console.error("Error generating PDF:", error);
      alert(`Error generating PDF: ${error?.message || "Unknown error"}`);
    }
  }

  function handleClearFilters() {
    setSelectedAttorney("");
    setSelectedClients([]);
    setSelectedMatters([]);
    setDateFrom("");
    setDateTo("");
    setFullPeriod(true);
    setSelectedBillingStatus("");
    setSelectedTimeSheetStatus("");
    setReportRows([]);
    setSummary(null);
  }

  return (
    <div className="space-y-4">
      {/* Filters Section */}
      <section className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-4 gap-4 mb-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">Attorney</label>
            <SearchableSelect
              options={[
                { value: "", label: "Select option" },
                ...attorneys.map((a) => ({ value: String(a.code), label: a.name })),
              ]}
              value={selectedAttorney}
              onChange={setSelectedAttorney}
              placeholder="Select option"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">Clients</label>
            <MultiSelect
              options={clients.map((c) => ({ value: c.code, label: c.name }))}
              value={selectedClients}
              onChange={setSelectedClients}
              placeholder="Select option(s)"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">Matters</label>
            <MultiSelect
              options={matters.map((m) => ({ value: m.code, label: m.name }))}
              value={selectedMatters}
              onChange={setSelectedMatters}
              placeholder="Select option(s)"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">Date From</label>
            <input
              type="date"
              className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
              value={dateFrom.includes("T") ? dateFrom.slice(0, 10) : dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              disabled={fullPeriod}
            />
          </div>
        </div>

        <div className="grid grid-cols-4 gap-4 mb-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">Date To</label>
            <input
              type="date"
              className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
              value={dateTo.includes("T") ? dateTo.slice(0, 10) : dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              disabled={fullPeriod}
            />
          </div>

          <div className="space-y-1 flex items-end">
            <label className="flex items-center gap-2 text-xs font-medium text-zinc-700">
              <input
                type="checkbox"
                checked={fullPeriod}
                onChange={(e) => setFullPeriod(e.target.checked)}
                className="rounded border-zinc-300 text-red-800 focus:ring-red-800"
              />
              Full Period
            </label>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">Billing Status</label>
            <SearchableSelect
              options={[
                { value: "", label: "Select option" },
                ...billingStatuses.map((b) => ({
                  value: String(b.value),
                  label: b.label,
                })),
              ]}
              value={selectedBillingStatus}
              onChange={setSelectedBillingStatus}
              placeholder="Select option"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">Time Sheet Status</label>
            <SearchableSelect
              options={[
                { value: "", label: "Select option" },
                ...timeSheetStatuses.map((s) => ({
                  value: String(s.value),
                  label: s.label,
                })),
              ]}
              value={selectedTimeSheetStatus}
              onChange={setSelectedTimeSheetStatus}
              placeholder="Select option"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={loadReport}
            disabled={loading || !hasFilter}
            className="rounded bg-red-900 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50 disabled:cursor-not-allowed"
            title={!hasFilter ? "Please select at least one filter" : ""}
          >
            Get Data
          </button>
          <button
            type="button"
            onClick={handleClearFilters}
            className="rounded border border-zinc-300 bg-white px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
          >
            Clear All Filters
          </button>
        </div>
      </section>

      {/* Tabs Bar */}
      <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
        <div className="flex border-b border-zinc-200">
          <button
            type="button"
            onClick={handlePrintedInvoice}
            disabled={loading}
            className={`px-6 py-3 text-sm font-medium transition-colors ${
              activeTab === "printed"
                ? "border-b-2 border-red-900 bg-white text-red-900"
                : "bg-zinc-50 text-zinc-700 hover:bg-zinc-100 disabled:opacity-50"
            }`}
          >
            Printed Invoice
          </button>
          <button
            type="button"
            onClick={handleGeneratedReport}
            disabled={loading}
            className={`px-6 py-3 text-sm font-medium transition-colors ${
              activeTab === "generated"
                ? "border-b-2 border-red-900 bg-white text-red-900"
                : "bg-zinc-50 text-zinc-700 hover:bg-zinc-100 disabled:opacity-50"
            }`}
          >
            Generated Report
          </button>
          <button
            type="button"
            onClick={handleViewInvoices}
            disabled={invoicesLoading}
            className={`px-6 py-3 text-sm font-medium transition-colors ${
              activeTab === "view"
                ? "border-b-2 border-red-900 bg-white text-red-900"
                : "bg-zinc-50 text-zinc-700 hover:bg-zinc-100 disabled:opacity-50"
            }`}
          >
            View Invoices
          </button>
        </div>
      </section>

      {/* Table Section - Hidden when any other table is shown */}
      {!showBreakdownTable && !showInvoices && !showPrintedInvoices && (
      <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
          <h2 className="text-base font-semibold text-zinc-900">Time Sheets</h2>
          <button
            type="button"
            onClick={loadReport}
            disabled={loading || !hasFilter}
            className="rounded bg-red-900 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50 disabled:cursor-not-allowed"
            title={!hasFilter ? "Please select at least one filter" : ""}
          >
            Get Data
          </button>
        </div>

        {error && (
          <div className="px-4 py-2 bg-red-50 text-red-700 text-sm">{error}</div>
        )}

        {loading ? (
          <div className="px-4 py-8 text-center text-sm text-zinc-600">
            Loading...
          </div>
        ) : (
          <DataTable
            columns={columns as any}
            rows={rows}
            pageSize={50}
            sortColumnKey="timeSheetDate"
            sortDirection={sortDateDirection}
            onSortChange={(_key, direction) => setSortDateDirection(direction)}
            renderCell={({ row, column }) => {
              if (column.key === "actions") {
                return (
                  <button
                    type="button"
                    onClick={() => {
                      router.push(`/main/timesheet/${row.id}`);
                    }}
                    className="rounded bg-red-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800"
                  >
                    Edit Time Sheet
                  </button>
                );
              }
              if (column.key === "saveDiscard") {
                return (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRows((prev) => {
                          const next = new Set(prev);
                          next.delete(row.id);
                          return next;
                        });
                        alert("Saved successfully");
                      }}
                      className="rounded border border-zinc-300 bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-200"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRows((prev) => {
                          const next = new Set(prev);
                          next.delete(row.id);
                          return next;
                        });
                        alert("Discarded changes");
                      }}
                      className="rounded border border-zinc-300 bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-200"
                    >
                      Discard
                    </button>
                  </div>
                );
              }
              return null;
            }}
          />
        )}

        {summary && (
          <div className="border-t border-zinc-200 px-4 py-3 bg-zinc-50">
            <div className="flex justify-between text-sm">
              <span className="font-medium text-zinc-700">
                Total Durations: {totalDuration.toFixed(2)}
              </span>
              <span className="font-medium text-zinc-700">
                Total Cost: {totalCost.toFixed(2)}
              </span>
            </div>
          </div>
        )}
      </section>
      )}

      {/* Breakdown Table Section - Shown when "Generated Report" is clicked */}
      {showBreakdownTable && reportRows.length > 0 && (
        <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
            <h2 className="text-base font-semibold text-zinc-900">
              Breakdown of Professional Charges
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={generateBreakdownPDF}
                className="rounded border-2 border-red-900 bg-white px-4 py-2 text-sm font-medium text-red-900 hover:bg-red-50"
              >
                Print
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowBreakdownTable(false);
                  setActiveTab("");
                }}
                className="rounded border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
              >
                Close
              </button>
            </div>
          </div>

          <DataTable
            columns={columns as any}
            rows={rows}
            pageSize={10}
            renderCell={({ row, column }) => {
              // Get the current billing status for this row
              const originalStatus = originalBillingStatuses[row.id] || reportRows.find(r => r.id === row.id)?.billingStatus || "";
              const currentStatus = billingStatusChanges[row.id] !== undefined 
                ? billingStatusChanges[row.id] 
                : originalStatus;
              const isBilledStatus = isBilled(currentStatus);

              if (column.key === "actions") {
                return (
                  <button
                    type="button"
                    onClick={() => {
                      router.push(`/main/timesheet/${row.id}`);
                    }}
                    disabled={isBilledStatus}
                    className={`rounded px-3 py-1.5 text-xs font-medium ${
                      isBilledStatus
                        ? "bg-zinc-300 text-zinc-500 cursor-not-allowed"
                        : "bg-red-900 text-white hover:bg-red-800"
                    }`}
                    title={isBilledStatus ? "Cannot edit timesheet with Billed status" : ""}
                  >
                    Edit Time Sheet
                  </button>
                );
              }
              if (column.key === "billingStatus") {
                return (
                  <select
                    value={currentStatus}
                    onChange={(e) => {
                      const newStatus = e.target.value;
                      setBillingStatusChanges((prev) => ({
                        ...prev,
                        [row.id]: newStatus,
                      }));
                      // Store original value if not already stored
                      if (!originalBillingStatuses[row.id]) {
                        setOriginalBillingStatuses((prev) => ({
                          ...prev,
                          [row.id]: originalStatus,
                        }));
                      }
                      // Add to editing rows to enable Save/Discard
                      setEditingRows((prev) => {
                        const next = new Set(prev);
                        next.add(row.id);
                        return next;
                      });
                    }}
                    disabled={isBilledStatus}
                    className={`w-full rounded border px-2 py-1 text-xs ${
                      isBilledStatus
                        ? "border-zinc-300 bg-zinc-100 text-zinc-500 cursor-not-allowed"
                        : "border-zinc-300 focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                    }`}
                    title={isBilledStatus ? "Cannot change billing status when already Billed" : ""}
                  >
                    <option value="">Select status</option>
                    {billingStatuses.map((status) => (
                      <option key={status.value} value={status.label}>
                        {status.label}
                      </option>
                    ))}
                  </select>
                );
              }
              if (column.key === "saveDiscard") {
                const hasChanges = editingRows.has(row.id);
                const isDisabled = !hasChanges || isBilledStatus;

                return (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const newStatus = billingStatusChanges[row.id];
                          const timesheetRow = reportRows.find(r => r.id === row.id);
                          if (!timesheetRow) return;

                          // Find billing status ID from label
                          const billingStatusOption = billingStatuses.find(
                            (s) => s.label === newStatus
                          );
                          if (!billingStatusOption) {
                            alert("Invalid billing status");
                            return;
                          }

                          // Get the actual userId from the timesheet data
                          const timesheetRes = await fetch(`/api/timesheets/${row.id}`);
                          if (!timesheetRes.ok) {
                            throw new Error("Failed to fetch timesheet data");
                          }
                          const timesheetData = await timesheetRes.json();
                          const userId = timesheetData.timesheet?.userId || timesheetData.timesheet?.usersId;

                          if (!userId) {
                            throw new Error("User ID not found");
                          }

                          // Update timesheet billing status
                          const res = await fetch(`/api/timesheets/${row.id}`, {
                            method: "PUT",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              date: timesheetRow.timeSheetDate instanceof Date 
                                ? timesheetRow.timeSheetDate.toISOString().slice(0, 16)
                                : new Date(timesheetRow.timeSheetDate).toISOString().slice(0, 16),
                              userId: userId,
                              clientId: timesheetRow.clientId,
                              matterId: timesheetRow.matterId,
                              activityId: timesheetRow.activityId || 1,
                              timeDuration: timesheetRow.timeDuration,
                              hours: timesheetRow.timeSheetHours,
                              cost: timesheetRow.timeSheetCost,
                              timeSheetStatusId: timesheetRow.timeSheetStatusId,
                              comments: timesheetRow.comments,
                              active: timesheetRow.timeSheetIsActive,
                              billingStatusId: billingStatusOption.value,
                            }),
                          });

                          if (!res.ok) {
                            const errorData = await res.json();
                            throw new Error(errorData?.error || "Failed to update billing status");
                          }

                          // Remove from editing rows and clear changes
                          setEditingRows((prev) => {
                            const next = new Set(prev);
                            next.delete(row.id);
                            return next;
                          });
                          setBillingStatusChanges((prev) => {
                            const next = { ...prev };
                            delete next[row.id];
                            return next;
                          });
                          setOriginalBillingStatuses((prev) => {
                            const next = { ...prev };
                            next[row.id] = newStatus;
                            return next;
                          });

                          // Reload report data
                          await loadReport();
                          alert("Billing status updated successfully");
                        } catch (error: any) {
                          console.error("Error saving billing status:", error);
                          alert(`Error: ${error?.message || "Failed to save"}`);
                        }
                      }}
                      disabled={isDisabled}
                      title={isBilledStatus ? "Cannot save changes when billing status is Billed" : (isDisabled ? "No changes to save" : "")}
                      className={`rounded border border-zinc-300 px-3 py-1.5 text-xs font-medium ${
                        isDisabled
                          ? "bg-zinc-50 text-zinc-400 cursor-not-allowed"
                          : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                      }`}
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        // Restore original value
                        setBillingStatusChanges((prev) => {
                          const next = { ...prev };
                          delete next[row.id];
                          return next;
                        });
                        setEditingRows((prev) => {
                          const next = new Set(prev);
                          next.delete(row.id);
                          return next;
                        });
                      }}
                      disabled={isDisabled}
                      title={isBilledStatus ? "Cannot discard changes when billing status is Billed" : (isDisabled ? "No changes to discard" : "")}
                      className={`rounded border border-zinc-300 px-3 py-1.5 text-xs font-medium ${
                        isDisabled
                          ? "bg-zinc-50 text-zinc-400 cursor-not-allowed"
                          : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                      }`}
                    >
                      Discard
                    </button>
                  </div>
                );
              }
              return null;
            }}
          />
        </section>
      )}

      {/* Invoices Table Section - Shown when "View Invoices" is clicked, above Invoice layout */}
      {showInvoices && reportRows.length > 0 && (
        <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
            <h2 className="text-base font-semibold text-zinc-900">Invoices</h2>
            <button
              type="button"
              onClick={() => {
                setShowInvoices(false);
                setActiveTab("");
              }}
              className="rounded border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
            >
              Close
            </button>
          </div>

          {loading ? (
            <div className="px-4 py-8 text-center text-sm text-zinc-600">
              Loading...
            </div>
          ) : filteredRowsForInvoices.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-zinc-600">
              No invoices available (all timesheets are already billed)
            </div>
          ) : (
            <DataTable
              columns={columns as any}
              rows={filteredRowsForInvoices}
              pageSize={15}
              renderCell={({ row, column }) => {
                if (column.key === "saveDiscard") {
                  const hasChanges = editingRows.has(row.id);
                  const isDisabled = !hasChanges;

                  return (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const newStatus = billingStatusChanges[row.id];
                            const timesheetRow = reportRows.find(r => r.id === row.id);
                            if (!timesheetRow) return;

                            // Find billing status ID from label
                            const billingStatusOption = billingStatuses.find(
                              (s) => s.label === newStatus
                            );
                            if (!billingStatusOption) {
                              alert("Invalid billing status");
                              return;
                            }

                            // Get the actual userId from the timesheet data
                            const timesheetRes = await fetch(`/api/timesheets/${row.id}`);
                            if (!timesheetRes.ok) {
                              throw new Error("Failed to fetch timesheet data");
                            }
                            const timesheetData = await timesheetRes.json();
                            const userId = timesheetData.timesheet?.userId || timesheetData.timesheet?.usersId;

                            if (!userId) {
                              throw new Error("User ID not found");
                            }

                            // Update timesheet billing status
                            const res = await fetch(`/api/timesheets/${row.id}`, {
                              method: "PUT",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                date: timesheetRow.timeSheetDate instanceof Date 
                                  ? timesheetRow.timeSheetDate.toISOString().slice(0, 16)
                                  : new Date(timesheetRow.timeSheetDate).toISOString().slice(0, 16),
                                userId: userId,
                                clientId: timesheetRow.clientId,
                                matterId: timesheetRow.matterId,
                                activityId: timesheetRow.activityId || 1,
                                timeDuration: timesheetRow.timeDuration,
                                hours: timesheetRow.timeSheetHours,
                                cost: timesheetRow.timeSheetCost,
                                timeSheetStatusId: timesheetRow.timeSheetStatusId,
                                comments: timesheetRow.comments,
                                active: timesheetRow.timeSheetIsActive,
                                billingStatusId: billingStatusOption.value,
                              }),
                            });

                            if (!res.ok) {
                              const errorData = await res.json();
                              throw new Error(errorData?.error || "Failed to update billing status");
                            }

                            // Remove from editing rows and clear changes
                            setEditingRows((prev) => {
                              const next = new Set(prev);
                              next.delete(row.id);
                              return next;
                            });
                            setBillingStatusChanges((prev) => {
                              const next = { ...prev };
                              delete next[row.id];
                              return next;
                            });
                            setOriginalBillingStatuses((prev) => {
                              const next = { ...prev };
                              next[row.id] = newStatus;
                              return next;
                            });

                            // Reload report data
                            await loadReport();
                            alert("Billing status updated successfully");
                          } catch (error: any) {
                            console.error("Error saving billing status:", error);
                            alert(`Error: ${error?.message || "Failed to save"}`);
                          }
                        }}
                        disabled={isDisabled}
                        className={`rounded border border-zinc-300 px-3 py-1.5 text-xs font-medium ${
                          isDisabled
                            ? "bg-zinc-50 text-zinc-400 cursor-not-allowed"
                            : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                        }`}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          // Restore original value
                          setBillingStatusChanges((prev) => {
                            const next = { ...prev };
                            delete next[row.id];
                            return next;
                          });
                          setEditingRows((prev) => {
                            const next = new Set(prev);
                            next.delete(row.id);
                            return next;
                          });
                        }}
                        disabled={isDisabled}
                        className={`rounded border border-zinc-300 px-3 py-1.5 text-xs font-medium ${
                          isDisabled
                            ? "bg-zinc-50 text-zinc-400 cursor-not-allowed"
                            : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                        }`}
                      >
                        Discard
                      </button>
                    </div>
                  );
                }
                if (column.key === "billingStatus") {
                  const originalStatus = originalBillingStatuses[row.id] || reportRows.find(r => r.id === row.id)?.billingStatus || "";
                  const currentStatus = billingStatusChanges[row.id] !== undefined 
                    ? billingStatusChanges[row.id] 
                    : originalStatus;

                  return (
                    <select
                      value={currentStatus}
                      onChange={(e) => {
                        const newStatus = e.target.value;
                        setBillingStatusChanges((prev) => ({
                          ...prev,
                          [row.id]: newStatus,
                        }));
                        // Store original value if not already stored
                        if (!originalBillingStatuses[row.id]) {
                          setOriginalBillingStatuses((prev) => ({
                            ...prev,
                            [row.id]: originalStatus,
                          }));
                        }
                        // Add to editing rows to enable Save/Discard
                        setEditingRows((prev) => {
                          const next = new Set(prev);
                          next.add(row.id);
                          return next;
                        });
                      }}
                      className="w-full rounded border border-zinc-300 px-2 py-1 text-xs focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                    >
                      <option value="">Select status</option>
                      {billingStatuses.map((status) => (
                        <option key={status.value} value={status.label}>
                          {status.label}
                        </option>
                      ))}
                    </select>
                  );
                }
                return null;
              }}
            />
          )}

          {/* Summary Section */}
          {filteredRowsForInvoices.length > 0 && (
            <div className="border-t border-zinc-200 px-4 py-3 bg-zinc-50">
              <div className="flex justify-between text-sm">
                <span className="font-medium text-zinc-700">
                  Total Durations: {filteredRowsForInvoices.reduce((sum, row) => sum + (row.timeDuration || 0), 0).toFixed(2)}
                </span>
                <span className="font-medium text-zinc-700">
                  Total Cost: {filteredRowsForInvoices.reduce((sum, row) => sum + ((row.rating || 0) * (row.timeDuration || 0)), 0).toFixed(2)}
                </span>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Total Durations and Total Cost - Between table and invoice layout */}
      {showInvoices && filteredRowsForInvoices.length > 0 && (
        <section className="mt-6 rounded-lg border border-zinc-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-6" style={{ fontFamily: 'Helvetica, Arial, sans-serif', fontSize: '11pt' }}>
            <div className="flex items-center gap-2">
              <span className="font-bold text-zinc-900">Total Durations:</span>
              <input
                type="number"
                step="0.01"
                className="w-24 rounded border border-zinc-300 px-2 py-1 text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                value={invoiceTotalDuration}
                onChange={(e) => setInvoiceTotalDuration(parseFloat(e.target.value) || 0)}
                style={{ fontSize: '11pt', fontFamily: 'Helvetica, Arial, sans-serif' }}
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-zinc-900">Total Cost:</span>
              <input
                type="number"
                step="0.01"
                className="w-32 rounded border border-zinc-300 px-2 py-1 text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                value={invoiceTotalCost}
                onChange={(e) => setInvoiceTotalCost(parseFloat(e.target.value) || 0)}
                style={{ fontSize: '11pt', fontFamily: 'Helvetica, Arial, sans-serif' }}
              />
            </div>
          </div>
        </section>
      )}

      {/* Invoice Section - Only shown when "View Invoices" is clicked */}
      {showInvoices && filteredRowsForInvoices.length > 0 && (
        <section className="mt-6 bg-white p-8" style={{ fontFamily: 'Helvetica, Arial, sans-serif', width: '210mm', minHeight: '297mm', margin: '0 auto', padding: '20mm' }}>
          {/* Header with Logo and Title */}
          <div className="mb-8">
            {/* Logo on first row - right aligned */}
            <div className="flex justify-end mb-4">
              <img
                src="https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQT1HMG_DmBNIESLwXHdz6xlxrsge8z-PNXaw&s"
                alt="Firm logo"
                style={{ height: '50px', width: 'auto' }}
              />
            </div>
            
            {/* Title on second row - centered with underline */}
            <div className="text-center">
              <h2 className="font-bold text-zinc-900 mb-1" style={{ fontSize: '11pt', fontFamily: 'Helvetica, Arial, sans-serif', fontWeight: 'bold' }}>
                Note of Professional Charges
              </h2>
              <div className="border-b border-zinc-900 mx-auto" style={{ width: '280px', marginTop: '3px' }}></div>
            </div>
          </div>

          {/* Client Details Section - Left aligned, single column */}
          <div className="mb-6" style={{ fontFamily: 'Helvetica, Arial, sans-serif', fontSize: '11pt' }}>
            <div className="space-y-3">
              <div className="flex items-start">
                <span className="font-bold text-zinc-900" style={{ minWidth: '110px', display: 'inline-block' }}>Client:</span>
                <span className="text-zinc-900">{clientNames}</span>
              </div>
              <div className="flex items-start">
                <span className="font-bold text-zinc-900" style={{ minWidth: '110px', display: 'inline-block' }}>File No.:</span>
                <input
                  type="text"
                  className="flex-1 border-0 border-b border-zinc-300 bg-transparent px-0 py-0 text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-0"
                  value={fileNumber}
                  onChange={(e) => setFileNumber(e.target.value)}
                  placeholder={matterCode}
                  style={{ fontSize: '11pt', fontFamily: 'Helvetica, Arial, sans-serif' }}
                />
              </div>
              <div className="flex items-start">
                <span className="font-bold text-zinc-900" style={{ minWidth: '110px', display: 'inline-block' }}>Invoice No.:</span>
                <input
                  type="text"
                  className="flex-1 border-0 border-b border-zinc-300 bg-transparent px-0 py-0 text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-0"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder="Enter invoice number"
                  style={{ fontSize: '11pt', fontFamily: 'Helvetica, Arial, sans-serif' }}
                />
              </div>
              <div className="flex items-start">
                <span className="font-bold text-zinc-900" style={{ minWidth: '110px', display: 'inline-block' }}>Re:</span>
                <input
                  type="text"
                  className="flex-1 border-0 border-b border-zinc-300 bg-transparent px-0 py-0 text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-0"
                  value={reField}
                  onChange={(e) => setReField(e.target.value)}
                  placeholder={matterName}
                  style={{ fontSize: '11pt', fontFamily: 'Helvetica, Arial, sans-serif' }}
                />
              </div>
              <div className="flex items-start">
                <span className="font-bold text-zinc-900" style={{ minWidth: '110px', display: 'inline-block' }}>Date:</span>
                <span className="text-zinc-900" style={{ fontSize: '11pt', fontFamily: 'Helvetica, Arial, sans-serif' }}>{new Date().toLocaleDateString("en-GB")}</span>
              </div>
            </div>
          </div>

          {/* Charges Summary Table */}
          <div className="mb-6">
            <table className="w-full border-collapse" style={{ fontFamily: 'Helvetica, Arial, sans-serif', fontSize: '11pt', border: '1px solid #000' }}>
              <thead>
                <tr style={{ backgroundColor: '#e5e5e5' }}>
                  <th className="px-4 py-2 text-left font-bold text-zinc-900" style={{ fontSize: '11pt', border: '1px solid #000' }}>
                    Description
                  </th>
                  <th className="px-4 py-2 text-right font-bold text-zinc-900" style={{ fontSize: '11pt', border: '1px solid #000' }}>
                    Amount in U.S. Dollars
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="px-4 py-2 text-zinc-900" style={{ fontSize: '11pt', border: '1px solid #000' }}>
                    Professional Charges (as per attached breakdown)
                  </td>
                  <td className="px-4 py-2 text-right text-zinc-900" style={{ fontSize: '11pt', border: '1px solid #000' }}>
                    {invoiceTotalCost.toFixed(2)}
                  </td>
                </tr>
                <tr style={{ backgroundColor: '#b4b4b4' }}>
                  <td className="px-4 py-2 font-bold text-zinc-900" style={{ fontSize: '11pt', border: '1px solid #000' }}>
                    Total
                  </td>
                  <td className="px-4 py-2 text-right font-bold text-zinc-900" style={{ fontSize: '11pt', border: '1px solid #000' }}>
                    {invoiceTotalCost.toFixed(2)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Total Amount Due in Words */}
          <div className="mb-6" style={{ fontFamily: 'Times New Roman, serif', fontSize: '14pt' }}>
            <p className="text-zinc-900" style={{ lineHeight: '1.5' }}>
              <span className="font-bold">Total Amount Due:</span> <span className="font-normal">{convertAmountToWords(invoiceTotalCost)}</span>
            </p>
          </div>

          {/* Method of Payment Section */}
          <div style={{ fontFamily: 'Times New Roman, serif', fontSize: '14pt', lineHeight: '1.3' }}>
            <p className="font-bold text-zinc-900 mb-2">Method of Payment:</p>
            <div style={{ fontSize: '14pt', lineHeight: '1.3' }}>
              <p className="text-zinc-900" style={{ marginBottom: '8px' }}>
                Kindly arrange for the transfer of the amount to our bank account with the Capital Bank of Jordan with the following particulars :
              </p>
              <p className="font-bold text-zinc-900" style={{ marginBottom: '4px' }}>ACCOUNT NAME: ALI SHARIF ZU'BI ADVOCATES & LEGAL CONSULTANTS</p>
              <p className="font-bold text-zinc-900" style={{ marginBottom: '4px' }}>ACCOUNT NO.: 02103/224332/00</p>
              <p className="text-zinc-900" style={{ marginBottom: '4px' }}>CAPITAL BANK OF JORDAN</p>
              <p className="font-bold text-zinc-900" style={{ marginBottom: '12px' }}>SWIFT CODE : EFBKJOAM</p>
              <div style={{ marginLeft: '20px', marginTop: '8px' }}>
                <p className="font-bold text-zinc-900" style={{ marginBottom: '4px' }}>CORRESPONDING BANK:</p>
                <p className="text-zinc-900" style={{ marginBottom: '2px' }}>BANK OF NEW YORK</p>
                <p className="text-zinc-900" style={{ marginBottom: '2px' }}>HEAD OFFICE</p>
                <p className="text-zinc-900" style={{ marginBottom: '2px' }}>48 WALL STREET</p>
                <p className="text-zinc-900" style={{ marginBottom: '2px' }}>NEW YORK, NEW YORK 10286</p>
                <p className="text-zinc-900" style={{ marginBottom: '2px' }}>ACC. NO. 8900331305</p>
                <p className="text-zinc-900" style={{ marginBottom: '2px' }}>Swift Code: IRVTUS3N</p>
                <p className="text-zinc-900" style={{ marginBottom: '8px' }}>ABA No. 021000018</p>
              </div>
              <p className="font-bold text-zinc-900" style={{ marginTop: '12px' }}>
                (PLEASE INSERT COMPANY NAME AND INVOICE NUMBER FOR IDENTIFICATION PURPOSES)
              </p>
            </div>
          </div>

          {/* Print Invoice Button */}
          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={handlePrintInvoice}
              disabled={invoicePrinted || allRecordsBilled}
              className={`rounded border-2 px-6 py-2 text-sm font-medium ${
                invoicePrinted || allRecordsBilled
                  ? "border-zinc-300 bg-zinc-100 text-zinc-400 cursor-not-allowed"
                  : "border-red-900 bg-white text-red-900 hover:bg-red-50"
              }`}
            >
              {invoicePrinted || allRecordsBilled ? "Invoice Printed" : "Print"}
            </button>
          </div>
        </section>
      )}


      {/* Printed Invoices Table Section - Shown when "Printed Invoice" is clicked */}
      {showPrintedInvoices && (
        <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
            <h2 className="text-base font-semibold text-zinc-900">Printed Invoices</h2>
            <button
              type="button"
              onClick={() => {
                setShowPrintedInvoices(false);
                setActiveTab("");
              }}
              className="rounded border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
            >
              Close
            </button>
          </div>

          {invoicesLoading ? (
            <div className="px-4 py-8 text-center text-sm text-zinc-600">
              Loading invoices...
            </div>
          ) : (
            <DataTable
              columns={[
                { key: "id", label: "ID", type: "number" as const },
                {
                  key: "invoiceNumber",
                  label: "InvoiceNumber",
                  type: "text" as const,
                },
                {
                  key: "invoiceDate",
                  label: "InvoiceDate",
                  type: "text" as const,
                },
                {
                  key: "clientName",
                  label: "ClientName",
                  type: "text" as const,
                },
                {
                  key: "matterName",
                  label: "MatterName",
                  type: "text" as const,
                },
                {
                  key: "actions",
                  label: "Actions",
                  type: "action" as const,
                  exportable: false,
                },
              ]}
              rows={invoices.map((inv) => ({
                id: inv.id,
                invoiceNumber: inv.invoiceNumber,
                invoiceDate: new Date(inv.invoiceDate).toLocaleDateString("en-GB"),
                clientName: inv.clientName,
                matterName: inv.matterName,
                actions: "Edit",
              }))}
              renderCell={({ row, column }) => {
                if (column.key === "actions") {
                  return (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        router.push(`/main/reports/invoice/${row.id}`);
                      }}
                      className="rounded bg-red-900 px-3 py-1 text-xs font-medium text-white hover:bg-red-800"
                    >
                      Edit
                    </button>
                  );
                }
                return null;
              }}
              pageSize={50}
            />
          )}
        </section>
      )}

    </div>
  );
}
