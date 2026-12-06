"use strict";
// src/types/biuro/siteExpense.types.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.isSiteExpenseApprovedForCost = isSiteExpenseApprovedForCost;
function isSiteExpenseApprovedForCost(exp) {
    return !exp.approval_status || exp.approval_status === 'APPROVED';
}
