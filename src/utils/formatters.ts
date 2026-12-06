export function formatCurrency(amount: number): string {
  if (isNaN(amount)) return '₹0.00';
  return '₹' + amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen'
];

const TENS = [
  '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'
];

function convertLessThanOneThousand(n: number): string {
  let str = '';
  if (n >= 100) {
    str += ONES[Math.floor(n / 100)] + ' Hundred ';
    n %= 100;
  }
  if (n >= 20) {
    str += TENS[Math.floor(n / 10)] + ' ';
    n %= 10;
  }
  if (n > 0) {
    str += ONES[n] + ' ';
  }
  return str.trim();
}

/**
 * Converts numbers to Indian numbering format words (Lakhs, Crores, Thousands)
 */
export function numberToIndianWords(num: number): string {
  if (num === 0) return 'Zero';
  const rounded = Math.round(num);
  let n = Math.abs(rounded);

  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  const remainder = n;

  let words = '';
  if (crore > 0) {
    words += convertLessThanOneThousand(crore) + ' Crore ';
  }
  if (lakh > 0) {
    words += convertLessThanOneThousand(lakh) + ' Lakh ';
  }
  if (thousand > 0) {
    words += convertLessThanOneThousand(thousand) + ' Thousand ';
  }
  if (remainder > 0) {
    words += convertLessThanOneThousand(remainder) + ' ';
  }

  return words.trim();
}

/**
 * Returns clean standard "Indian Rupees <Words> Only" without duplicate tokens
 */
export function formatChargeableWords(num: number): string {
  const words = numberToIndianWords(num);
  return `Indian Rupees ${words} Only`;
}

export function generateWhatsAppLink(phone: string, message: string): string {
  const cleanPhone = phone.replace(/[^0-9]/g, '');
  const encodedText = encodeURIComponent(message);
  return `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodedText}`;
}

export function generateMailToLink(email: string, subject: string, body: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export interface LineTaxCalculation {
  taxableAmount: number;
  taxableUnitRate: number;
  cgstRate: number;
  cgstAmount: number;
  sgstRate: number;
  sgstAmount: number;
  totalGstAmount: number;
  finalLineTotal: number;
}

/**
 * Calculates line-item taxable base, CGST, SGST, total tax, and final line total
 * based on whether the item rate is "Including GST" or "Excluding GST".
 * Strictly follows Rule 46 CGST compliance without any 1-paisa rounding errors.
 */
export function calculateLineItemTax(
  qty: number,
  bundledRate: number,
  discount: number = 0,
  gstRate: number = 18,
  isTaxInclusive: boolean = true,
  isTaxInvoice: boolean = true
): LineTaxCalculation {
  const quantity = Math.max(0, qty || 0);
  const lineDiscount = Math.max(0, discount || 0);
  const effectiveGst = isTaxInvoice ? Math.max(0, gstRate || 0) : 0;
  const halfGstRate = effectiveGst / 2;

  if (isTaxInvoice && effectiveGst > 0) {
    if (isTaxInclusive) {
      // Mode A: When "Including GST" (Tax Included) is Selected
      // 1. Final Line Total (Including Tax) = (Entered_Rate * Qty) - Discount
      const finalLineTotal = Math.max(0, quantity * bundledRate - lineDiscount);

      // 2. Reverse-Calculated Taxable Amount = Final Line Total / (1 + GST_Rate / 100)
      const taxableAmount = Number((finalLineTotal / (1 + effectiveGst / 100)).toFixed(2));

      // 3. Tax-Exclusive Unit Rate (for Rate/Item column in Tax Invoice)
      const taxableUnitRate = quantity > 0 ? Number((taxableAmount / quantity).toFixed(2)) : 0;

      // 4. Total GST, CGST & SGST Breakdown
      const totalGstAmount = Number((finalLineTotal - taxableAmount).toFixed(2));
      const cgstAmount = Number((totalGstAmount / 2).toFixed(2));
      const sgstAmount = Number((totalGstAmount - cgstAmount).toFixed(2));

      return {
        taxableAmount,
        taxableUnitRate,
        cgstRate: halfGstRate,
        cgstAmount,
        sgstRate: halfGstRate,
        sgstAmount,
        totalGstAmount,
        finalLineTotal,
      };
    } else {
      // Mode B: When "Excluding GST" (Tax Excluded) is Selected
      // 1. Taxable Amount (Before Tax) = (Entered_Rate * Qty) - Discount
      const taxableAmount = Math.max(0, quantity * bundledRate - lineDiscount);
      const taxableUnitRate = quantity > 0 ? Number((taxableAmount / quantity).toFixed(2)) : bundledRate;

      // 2. CGST & SGST Breakdown
      const halfRate = effectiveGst / 200;
      const cgstAmount = Number((taxableAmount * halfRate).toFixed(2));
      const sgstAmount = Number((taxableAmount * halfRate).toFixed(2));
      const totalGstAmount = Number((cgstAmount + sgstAmount).toFixed(2));

      // 3. Final Line Total = Taxable Amount + CGST + SGST
      const finalLineTotal = Number((taxableAmount + totalGstAmount).toFixed(2));

      return {
        taxableAmount,
        taxableUnitRate,
        cgstRate: halfGstRate,
        cgstAmount,
        sgstRate: halfGstRate,
        sgstAmount,
        totalGstAmount,
        finalLineTotal,
      };
    }
  }

  // Non-tax billing mode or 0% GST
  const finalLineTotal = Math.max(0, quantity * bundledRate - lineDiscount);
  return {
    taxableAmount: finalLineTotal,
    taxableUnitRate: quantity > 0 ? Number((finalLineTotal / quantity).toFixed(2)) : bundledRate,
    cgstRate: 0,
    cgstAmount: 0,
    sgstRate: 0,
    sgstAmount: 0,
    totalGstAmount: 0,
    finalLineTotal,
  };
}
