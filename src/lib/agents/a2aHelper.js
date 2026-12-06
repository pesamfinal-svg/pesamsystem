"use strict";
// src/lib/agents/a2aHelper.ts
// Pomocnik protokołu Google Agent-to-Agent (A2A)
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildA2ATaskResponse = buildA2ATaskResponse;
exports.dispatchA2ATask = dispatchA2ATask;
var sdk_1 = require("@a2a-js/sdk");
/**
 * Buduje znormalizowany obiekt A2A Task zgodnie ze specyfikacją @a2a-js/sdk
 */
function buildA2ATaskResponse(params) {
    var rawDataJson = params.data ? JSON.stringify(params.data) : '';
    return sdk_1.Task.fromJSON({
        id: params.taskId,
        contextId: params.contextId || "ctx_".concat(Date.now()),
        status: {
            state: params.state,
            message: {
                role: 'ROLE_AGENT',
                parts: [
                    {
                        content: {
                            $case: 'text',
                            value: params.messageText
                        }
                    }
                ]
            }
        },
        artifacts: rawDataJson ? [
            {
                name: 'result-data',
                parts: [
                    {
                        content: {
                            $case: 'text',
                            value: rawDataJson
                        }
                    }
                ]
            }
        ] : [],
        metadata: __assign({ speechReply: params.messageText }, (params.metadata || {}))
    });
}
/**
 * Klient A2A wywołujący agenta przez HTTP POST z nagłówkami A2A
 */
function dispatchA2ATask(agentEndpoint, payload, baseUrl) {
    return __awaiter(this, void 0, void 0, function () {
        var fullUrl, res, taskJson, task, speechReply, data, dataArtifact, raw, rawState, stateStr;
        var _a;
        var _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o;
        return __generator(this, function (_p) {
            switch (_p.label) {
                case 0:
                    fullUrl = agentEndpoint.startsWith('http')
                        ? agentEndpoint
                        : "".concat(baseUrl || 'http://localhost:3000').concat(agentEndpoint);
                    return [4 /*yield*/, fetch(fullUrl, {
                            method: 'POST',
                            headers: (_a = {
                                    'Content-Type': 'application/json'
                                },
                                _a[sdk_1.A2A_VERSION_HEADER] = sdk_1.A2A_PROTOCOL_VERSION,
                                _a),
                            body: JSON.stringify({
                                message: {
                                    role: 'ROLE_USER',
                                    parts: [{ text: payload.userMessage }]
                                },
                                context: {
                                    user: payload.userContext,
                                    session: payload.sessionContext
                                }
                            })
                        })];
                case 1:
                    res = _p.sent();
                    if (!res.ok) {
                        throw new Error("A2A Agent [".concat(agentEndpoint, "] HTTP Error ").concat(res.status, ": ").concat(res.statusText));
                    }
                    return [4 /*yield*/, res.json()];
                case 2:
                    taskJson = _p.sent();
                    task = sdk_1.Task.fromJSON(taskJson);
                    speechReply = ((_b = task.metadata) === null || _b === void 0 ? void 0 : _b.speechReply) ||
                        ((_g = (_f = (_e = (_d = (_c = task.status) === null || _c === void 0 ? void 0 : _c.message) === null || _d === void 0 ? void 0 : _d.parts) === null || _e === void 0 ? void 0 : _e[0]) === null || _f === void 0 ? void 0 : _f.content) === null || _g === void 0 ? void 0 : _g.value) ||
                        'Zadanie zostało przetworzone.';
                    data = null;
                    dataArtifact = (_h = task.artifacts) === null || _h === void 0 ? void 0 : _h.find(function (a) { return a.name === 'result-data'; });
                    if ((_k = (_j = dataArtifact === null || dataArtifact === void 0 ? void 0 : dataArtifact.parts) === null || _j === void 0 ? void 0 : _j[0]) === null || _k === void 0 ? void 0 : _k.content) {
                        try {
                            raw = dataArtifact.parts[0].content.value;
                            data = JSON.parse(raw);
                        }
                        catch (_q) {
                            data = null;
                        }
                    }
                    rawState = (_l = task.status) === null || _l === void 0 ? void 0 : _l.state;
                    stateStr = 'COMPLETED';
                    if (rawState === sdk_1.TaskState.TASK_STATE_INPUT_REQUIRED) {
                        stateStr = 'INPUT_REQUIRED';
                    }
                    else if (rawState === sdk_1.TaskState.TASK_STATE_FAILED) {
                        stateStr = 'FAILED';
                    }
                    return [2 /*return*/, {
                            taskId: task.id || "task_".concat(Date.now()),
                            state: stateStr,
                            speechReply: speechReply,
                            data: data,
                            missingFields: ((_m = task.metadata) === null || _m === void 0 ? void 0 : _m.missingFields) || [],
                            quickReplies: ((_o = task.metadata) === null || _o === void 0 ? void 0 : _o.quickReplies) || []
                        }];
            }
        });
    });
}
