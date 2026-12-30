/** Shared packaging vocabulary. Lanes import this and do not redefine the codes. */

export const PRODUCER_STATUS = ['recorded_yes', 'recorded_no', 'unknown'] as const;
export const PACK_KIND = ['product', 'shipping'] as const;
export const COMPONENT_SOURCE = ['weighed', 'supplier_sheet', 'none'] as const;
export const BOOKING_SOURCE = ['order_line', 'shipment', 'piece', 'credit'] as const;
export const OPEN_POINT_KIND = ['missing_weight', 'refund', 'foreign', 'mismatch', 'year_unclear', 'second_system', 'intra_year', 'code'] as const;
/** Stored report types. HMM1 is valid in the saved XSD and is not in this list because version 1 does not write it. */
export const REPORT_TYPE = ['HPM1', 'HJM1', 'HNM1', 'HAM1'] as const;

export const MATERIAL_CODES_UNTIL_2026 = ['10000', '20000', '30000', '40000', '50000', '60000', '70000', '80000'] as const;
export const MATERIAL_CODES_FROM_2027 = ['10000', '20000', '30000', '40000', '50000', '68000', '70000', '80000'] as const;
