/*eslint-disable block-scoped-var, id-length, no-control-regex, no-magic-numbers, no-mixed-operators, no-prototype-builtins, no-redeclare, no-shadow, no-var, sort-vars, default-case, jsdoc/require-param*/
(function($protobuf) {
    "use strict";

    var $Reader = $protobuf.Reader, $Writer = $protobuf.Writer, $util = $protobuf.util;
    var $Object = $util.global.Object, $undefined = $util.global.undefined, $Error = $util.global.Error, $RangeError = $util.global.RangeError, $TypeError = $util.global.TypeError, $Boolean = $util.global.Boolean, $String = $util.global.String, $Array = $util.global.Array, $Number = $util.global.Number, $parseInt = $util.global.parseInt, $BigInt = $util.global.BigInt;

    var $root = $protobuf.roots["CodexWebProto"] || ($protobuf.roots["CodexWebProto"] = {});

    $root.codexweb = (function() {

        var codexweb = {};

        codexweb.v1 = (function() {

            var v1 = {};

            v1.JsonValue = (function() {

                var JsonValue = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                JsonValue.prototype.nullValue = null;
                JsonValue.prototype.boolValue = null;
                JsonValue.prototype.numberJson = null;
                JsonValue.prototype.stringValue = null;
                JsonValue.prototype.arrayValue = null;
                JsonValue.prototype.objectValue = null;

                var $oneOfFields;

                $Object.defineProperty(JsonValue.prototype, "kind", {
                    get: $util.oneOfGetter($oneOfFields = ["nullValue", "boolValue", "numberJson", "stringValue", "arrayValue", "objectValue"]),
                    set: $util.oneOfSetter($oneOfFields)
                });

                JsonValue.create = function(properties) {
                    return new JsonValue(properties);
                };

                JsonValue.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.nullValue != null && $Object.hasOwnProperty.call(message, "nullValue"))
                        writer.uint32(8).int32(message.nullValue);
                    if (message.boolValue != null && $Object.hasOwnProperty.call(message, "boolValue"))
                        writer.uint32(16).bool(message.boolValue);
                    if (message.numberJson != null && $Object.hasOwnProperty.call(message, "numberJson"))
                        writer.uint32(26).string(message.numberJson);
                    if (message.stringValue != null && $Object.hasOwnProperty.call(message, "stringValue"))
                        writer.uint32(34).string(message.stringValue);
                    if (message.arrayValue != null && $Object.hasOwnProperty.call(message, "arrayValue"))
                        $root.codexweb.v1.JsonArray.encode(message.arrayValue, writer.uint32(42).fork(), _depth + 1).ldelim();
                    if (message.objectValue != null && $Object.hasOwnProperty.call(message, "objectValue"))
                        $root.codexweb.v1.JsonObject.encode(message.objectValue, writer.uint32(50).fork(), _depth + 1).ldelim();
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                JsonValue.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                JsonValue.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.JsonValue();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 0)
                                    break;
                                message.nullValue = reader.int32();
                                message.kind = "nullValue";
                                continue;
                            }
                        case 2: {
                                if (wireType !== 0)
                                    break;
                                message.boolValue = reader.bool();
                                message.kind = "boolValue";
                                continue;
                            }
                        case 3: {
                                if (wireType !== 2)
                                    break;
                                message.numberJson = reader.stringVerify();
                                message.kind = "numberJson";
                                continue;
                            }
                        case 4: {
                                if (wireType !== 2)
                                    break;
                                message.stringValue = reader.stringVerify();
                                message.kind = "stringValue";
                                continue;
                            }
                        case 5: {
                                if (wireType !== 2)
                                    break;
                                message.arrayValue = $root.codexweb.v1.JsonArray.decode(reader, reader.size(), $undefined, _depth + 1, message.arrayValue);
                                message.kind = "arrayValue";
                                continue;
                            }
                        case 6: {
                                if (wireType !== 2)
                                    break;
                                message.objectValue = $root.codexweb.v1.JsonObject.decode(reader, reader.size(), $undefined, _depth + 1, message.objectValue);
                                message.kind = "objectValue";
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                JsonValue.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                JsonValue.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    var properties = {};
                    if (message.nullValue != null && $Object.hasOwnProperty.call(message, "nullValue")) {
                        properties.kind = 1;
                        if (typeof message.nullValue !== "number" || (message.nullValue | 0) !== message.nullValue)
                            return "nullValue: enum value expected";
                    }
                    if (message.boolValue != null && $Object.hasOwnProperty.call(message, "boolValue")) {
                        if (properties.kind === 1)
                            return "kind: multiple values";
                        properties.kind = 1;
                        if (typeof message.boolValue !== "boolean")
                            return "boolValue: boolean expected";
                    }
                    if (message.numberJson != null && $Object.hasOwnProperty.call(message, "numberJson")) {
                        if (properties.kind === 1)
                            return "kind: multiple values";
                        properties.kind = 1;
                        if (!$util.isString(message.numberJson))
                            return "numberJson: string expected";
                    }
                    if (message.stringValue != null && $Object.hasOwnProperty.call(message, "stringValue")) {
                        if (properties.kind === 1)
                            return "kind: multiple values";
                        properties.kind = 1;
                        if (!$util.isString(message.stringValue))
                            return "stringValue: string expected";
                    }
                    if (message.arrayValue != null && $Object.hasOwnProperty.call(message, "arrayValue")) {
                        if (properties.kind === 1)
                            return "kind: multiple values";
                        properties.kind = 1;
                        {
                            var error = $root.codexweb.v1.JsonArray.verify(message.arrayValue, _depth + 1);
                            if (error)
                                return "arrayValue." + error;
                        }
                    }
                    if (message.objectValue != null && $Object.hasOwnProperty.call(message, "objectValue")) {
                        if (properties.kind === 1)
                            return "kind: multiple values";
                        properties.kind = 1;
                        {
                            var error = $root.codexweb.v1.JsonObject.verify(message.objectValue, _depth + 1);
                            if (error)
                                return "objectValue." + error;
                        }
                    }
                    return null;
                };

                JsonValue.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.JsonValue)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.JsonValue: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.JsonValue();
                    switch (object.nullValue) {
                    case "JSON_NULL_UNSPECIFIED":
                    case 0:
                        message.nullValue = 0;
                        break;
                    case "JSON_NULL_VALUE":
                    case 1:
                        message.nullValue = 1;
                        break;
                    default:
                        if (typeof object.nullValue === "number" && (object.nullValue | 0) === object.nullValue)
                            message.nullValue = object.nullValue;
                    }
                    if (object.boolValue != null)
                        message.boolValue = $Boolean(object.boolValue);
                    if (object.numberJson != null)
                        message.numberJson = $String(object.numberJson);
                    if (object.stringValue != null)
                        message.stringValue = $String(object.stringValue);
                    if (object.arrayValue != null) {
                        if (!$util.isObject(object.arrayValue))
                            throw $TypeError(".codexweb.v1.JsonValue.arrayValue: object expected");
                        message.arrayValue = $root.codexweb.v1.JsonArray.fromObject(object.arrayValue, _depth + 1);
                    }
                    if (object.objectValue != null) {
                        if (!$util.isObject(object.objectValue))
                            throw $TypeError(".codexweb.v1.JsonValue.objectValue: object expected");
                        message.objectValue = $root.codexweb.v1.JsonObject.fromObject(object.objectValue, _depth + 1);
                    }
                    return message;
                };

                JsonValue.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (message.nullValue != null && $Object.hasOwnProperty.call(message, "nullValue")) {
                        object.nullValue = options.enums === $String ? $root.codexweb.v1.JsonNull[message.nullValue] === $undefined ? message.nullValue : $root.codexweb.v1.JsonNull[message.nullValue] : message.nullValue;
                        if (options.oneofs)
                            object.kind = "nullValue";
                    }
                    if (message.boolValue != null && $Object.hasOwnProperty.call(message, "boolValue")) {
                        object.boolValue = message.boolValue;
                        if (options.oneofs)
                            object.kind = "boolValue";
                    }
                    if (message.numberJson != null && $Object.hasOwnProperty.call(message, "numberJson")) {
                        object.numberJson = message.numberJson;
                        if (options.oneofs)
                            object.kind = "numberJson";
                    }
                    if (message.stringValue != null && $Object.hasOwnProperty.call(message, "stringValue")) {
                        object.stringValue = message.stringValue;
                        if (options.oneofs)
                            object.kind = "stringValue";
                    }
                    if (message.arrayValue != null && $Object.hasOwnProperty.call(message, "arrayValue")) {
                        object.arrayValue = $root.codexweb.v1.JsonArray.toObject(message.arrayValue, options, _depth + 1);
                        if (options.oneofs)
                            object.kind = "arrayValue";
                    }
                    if (message.objectValue != null && $Object.hasOwnProperty.call(message, "objectValue")) {
                        object.objectValue = $root.codexweb.v1.JsonObject.toObject(message.objectValue, options, _depth + 1);
                        if (options.oneofs)
                            object.kind = "objectValue";
                    }
                    return object;
                };

                JsonValue.prototype.toJSON = function() {
                    return JsonValue.toObject(this, $protobuf.util.toJSONOptions);
                };

                JsonValue.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.JsonValue";
                };

                return JsonValue;
            })();

            v1.JsonNull = (function() {
                var valuesById = $Object.create(null), values = $Object.create(valuesById);
                values[valuesById[0] = "JSON_NULL_UNSPECIFIED"] = 0;
                values[valuesById[1] = "JSON_NULL_VALUE"] = 1;
                return values;
            })();

            v1.JsonArray = (function() {

                var JsonArray = function (properties) {
                    this.values = [];
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                JsonArray.prototype.values = $util.emptyArray;

                JsonArray.create = function(properties) {
                    return new JsonArray(properties);
                };

                JsonArray.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.values != null && message.values.length)
                        for (var i = 0; i < message.values.length; ++i)
                            $root.codexweb.v1.JsonValue.encode(message.values[i], writer.uint32(10).fork(), _depth + 1).ldelim();
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                JsonArray.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                JsonArray.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.JsonArray();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if (!(message.values && message.values.length))
                                    message.values = [];
                                message.values.push($root.codexweb.v1.JsonValue.decode(reader, reader.size(), $undefined, _depth + 1));
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                JsonArray.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                JsonArray.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.values != null && $Object.hasOwnProperty.call(message, "values")) {
                        if (!$Array.isArray(message.values))
                            return "values: array expected";
                        for (var i = 0; i < message.values.length; ++i) {
                            var error = $root.codexweb.v1.JsonValue.verify(message.values[i], _depth + 1);
                            if (error)
                                return "values." + error;
                        }
                    }
                    return null;
                };

                JsonArray.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.JsonArray)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.JsonArray: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.JsonArray();
                    if (object.values) {
                        if (!$Array.isArray(object.values))
                            throw $TypeError(".codexweb.v1.JsonArray.values: array expected");
                        message.values = $Array(object.values.length);
                        for (var i = 0; i < object.values.length; ++i) {
                            if (!$util.isObject(object.values[i]))
                                throw $TypeError(".codexweb.v1.JsonArray.values: object expected");
                            message.values[i] = $root.codexweb.v1.JsonValue.fromObject(object.values[i], _depth + 1);
                        }
                    }
                    return message;
                };

                JsonArray.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.arrays || options.defaults)
                        object.values = [];
                    if (message.values && message.values.length) {
                        object.values = $Array(message.values.length);
                        for (var j = 0; j < message.values.length; ++j)
                            object.values[j] = $root.codexweb.v1.JsonValue.toObject(message.values[j], options, _depth + 1);
                    }
                    return object;
                };

                JsonArray.prototype.toJSON = function() {
                    return JsonArray.toObject(this, $protobuf.util.toJSONOptions);
                };

                JsonArray.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.JsonArray";
                };

                return JsonArray;
            })();

            v1.JsonObject = (function() {

                var JsonObject = function (properties) {
                    this.fields = {};
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                JsonObject.prototype.fields = $util.emptyObject;

                JsonObject.create = function(properties) {
                    return new JsonObject(properties);
                };

                JsonObject.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.fields != null && $Object.hasOwnProperty.call(message, "fields"))
                        for (var keys = $Object.keys(message.fields), i = 0; i < keys.length; ++i) {
                            writer.uint32(10).fork().uint32(10).string(keys[i]);
                            $root.codexweb.v1.JsonValue.encode(message.fields[keys[i]], writer.uint32(18).fork(), _depth + 1).ldelim().ldelim();
                        }
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                JsonObject.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                JsonObject.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, key, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.JsonObject();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if (message.fields === $util.emptyObject)
                                    message.fields = {};
                                var end2 = reader.size() + reader.pos;
                                if (end2 > reader.len)
                                    throw $RangeError("index out of range");
                                reader.len = end2;
                                key = "";
                                value = null;
                                while (reader.pos < end2) {
                                    var tag2 = reader.tag();
                                    wireType = tag2 & 7;
                                    switch (tag2 >>>= 3) {
                                    case 1:
                                        if (wireType !== 2)
                                            break;
                                        key = reader.stringVerify();
                                        continue;
                                    case 2:
                                        if (wireType !== 2)
                                            break;
                                        value = $root.codexweb.v1.JsonValue.decode(reader, reader.size(), $undefined, _depth + 1, value);
                                        continue;
                                    }
                                    reader.skipType(wireType, _depth, tag2);
                                }
                                if (reader.pos !== end2)
                                    throw $RangeError("index out of range");
                                reader.len = end;
                                if (key === "__proto__")
                                    $util.makeProp(message.fields, key);
                                message.fields[key] = value || new $root.codexweb.v1.JsonValue();
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                JsonObject.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                JsonObject.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.fields != null && $Object.hasOwnProperty.call(message, "fields")) {
                        if (!$util.isObject(message.fields))
                            return "fields: object expected";
                        var key = $Object.keys(message.fields);
                        for (var i = 0; i < key.length; ++i) {
                            var error = $root.codexweb.v1.JsonValue.verify(message.fields[key[i]], _depth + 1);
                            if (error)
                                return "fields." + error;
                        }
                    }
                    return null;
                };

                JsonObject.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.JsonObject)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.JsonObject: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.JsonObject();
                    if (object.fields) {
                        if (!$util.isObject(object.fields))
                            throw $TypeError(".codexweb.v1.JsonObject.fields: object expected");
                        message.fields = {};
                        for (var keys = $Object.keys(object.fields), i = 0; i < keys.length; ++i) {
                            if (keys[i] === "__proto__")
                                $util.makeProp(message.fields, keys[i]);
                            if (!$util.isObject(object.fields[keys[i]]))
                                throw $TypeError(".codexweb.v1.JsonObject.fields: object expected");
                            message.fields[keys[i]] = $root.codexweb.v1.JsonValue.fromObject(object.fields[keys[i]], _depth + 1);
                        }
                    }
                    return message;
                };

                JsonObject.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.objects || options.defaults)
                        object.fields = {};
                    var keys2;
                    if (message.fields && (keys2 = $Object.keys(message.fields)).length) {
                        object.fields = {};
                        for (var j = 0; j < keys2.length; ++j) {
                            if (keys2[j] === "__proto__")
                                $util.makeProp(object.fields, keys2[j]);
                            object.fields[keys2[j]] = $root.codexweb.v1.JsonValue.toObject(message.fields[keys2[j]], options, _depth + 1);
                        }
                    }
                    return object;
                };

                JsonObject.prototype.toJSON = function() {
                    return JsonObject.toObject(this, $protobuf.util.toJSONOptions);
                };

                JsonObject.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.JsonObject";
                };

                return JsonObject;
            })();

            v1.ApiError = (function() {

                var ApiError = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                ApiError.prototype.code = "";
                ApiError.prototype.message = "";
                ApiError.prototype.details = null;
                ApiError.prototype.retryable = false;

                ApiError.create = function(properties) {
                    return new ApiError(properties);
                };

                ApiError.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.code != null && $Object.hasOwnProperty.call(message, "code") && message.code !== "")
                        writer.uint32(10).string(message.code);
                    if (message.message != null && $Object.hasOwnProperty.call(message, "message") && message.message !== "")
                        writer.uint32(18).string(message.message);
                    if (message.details != null && $Object.hasOwnProperty.call(message, "details"))
                        $root.codexweb.v1.JsonValue.encode(message.details, writer.uint32(26).fork(), _depth + 1).ldelim();
                    if (message.retryable != null && $Object.hasOwnProperty.call(message, "retryable") && message.retryable !== false)
                        writer.uint32(32).bool(message.retryable);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                ApiError.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                ApiError.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.ApiError();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.code = value;
                                else
                                    delete message.code;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.message = value;
                                else
                                    delete message.message;
                                continue;
                            }
                        case 3: {
                                if (wireType !== 2)
                                    break;
                                message.details = $root.codexweb.v1.JsonValue.decode(reader, reader.size(), $undefined, _depth + 1, message.details);
                                continue;
                            }
                        case 4: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.bool())
                                    message.retryable = value;
                                else
                                    delete message.retryable;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                ApiError.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                ApiError.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.code != null && $Object.hasOwnProperty.call(message, "code"))
                        if (!$util.isString(message.code))
                            return "code: string expected";
                    if (message.message != null && $Object.hasOwnProperty.call(message, "message"))
                        if (!$util.isString(message.message))
                            return "message: string expected";
                    if (message.details != null && $Object.hasOwnProperty.call(message, "details")) {
                        var error = $root.codexweb.v1.JsonValue.verify(message.details, _depth + 1);
                        if (error)
                            return "details." + error;
                    }
                    if (message.retryable != null && $Object.hasOwnProperty.call(message, "retryable"))
                        if (typeof message.retryable !== "boolean")
                            return "retryable: boolean expected";
                    return null;
                };

                ApiError.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.ApiError)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.ApiError: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.ApiError();
                    if (object.code != null)
                        if (typeof object.code !== "string" || object.code.length)
                            message.code = $String(object.code);
                    if (object.message != null)
                        if (typeof object.message !== "string" || object.message.length)
                            message.message = $String(object.message);
                    if (object.details != null) {
                        if (!$util.isObject(object.details))
                            throw $TypeError(".codexweb.v1.ApiError.details: object expected");
                        message.details = $root.codexweb.v1.JsonValue.fromObject(object.details, _depth + 1);
                    }
                    if (object.retryable != null)
                        if (object.retryable)
                            message.retryable = $Boolean(object.retryable);
                    return message;
                };

                ApiError.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults) {
                        object.code = "";
                        object.message = "";
                        object.details = null;
                        object.retryable = false;
                    }
                    if (message.code != null && $Object.hasOwnProperty.call(message, "code"))
                        object.code = message.code;
                    if (message.message != null && $Object.hasOwnProperty.call(message, "message"))
                        object.message = message.message;
                    if (message.details != null && $Object.hasOwnProperty.call(message, "details"))
                        object.details = $root.codexweb.v1.JsonValue.toObject(message.details, options, _depth + 1);
                    if (message.retryable != null && $Object.hasOwnProperty.call(message, "retryable"))
                        object.retryable = message.retryable;
                    return object;
                };

                ApiError.prototype.toJSON = function() {
                    return ApiError.toObject(this, $protobuf.util.toJSONOptions);
                };

                ApiError.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.ApiError";
                };

                return ApiError;
            })();

            v1.Empty = (function() {

                var Empty = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                Empty.create = function(properties) {
                    return new Empty(properties);
                };

                Empty.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                Empty.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                Empty.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.Empty();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        reader.skipType(tag & 7, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                Empty.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                Empty.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    return null;
                };

                Empty.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.Empty)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.Empty: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    return new $root.codexweb.v1.Empty();
                };

                Empty.toObject = function () {
                    return {};
                };

                Empty.prototype.toJSON = function() {
                    return Empty.toObject(this, $protobuf.util.toJSONOptions);
                };

                Empty.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.Empty";
                };

                return Empty;
            })();

            v1.ThreadListRequest = (function() {

                var ThreadListRequest = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                ThreadListRequest.prototype.cursor = null;

                var $oneOfFields;

                // Virtual OneOf for proto3 optional field
                $Object.defineProperty(ThreadListRequest.prototype, "_cursor", {
                    get: $util.oneOfGetter($oneOfFields = ["cursor"]),
                    set: $util.oneOfSetter($oneOfFields)
                });

                ThreadListRequest.create = function(properties) {
                    return new ThreadListRequest(properties);
                };

                ThreadListRequest.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.cursor != null && $Object.hasOwnProperty.call(message, "cursor"))
                        writer.uint32(10).string(message.cursor);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                ThreadListRequest.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                ThreadListRequest.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.ThreadListRequest();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                message.cursor = reader.stringVerify();
                                message._cursor = "cursor";
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                ThreadListRequest.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                ThreadListRequest.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    var properties = {};
                    if (message.cursor != null && $Object.hasOwnProperty.call(message, "cursor")) {
                        properties._cursor = 1;
                        if (!$util.isString(message.cursor))
                            return "cursor: string expected";
                    }
                    return null;
                };

                ThreadListRequest.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.ThreadListRequest)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.ThreadListRequest: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.ThreadListRequest();
                    if (object.cursor != null)
                        message.cursor = $String(object.cursor);
                    return message;
                };

                ThreadListRequest.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (message.cursor != null && $Object.hasOwnProperty.call(message, "cursor"))
                        object.cursor = message.cursor;
                    return object;
                };

                ThreadListRequest.prototype.toJSON = function() {
                    return ThreadListRequest.toObject(this, $protobuf.util.toJSONOptions);
                };

                ThreadListRequest.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.ThreadListRequest";
                };

                return ThreadListRequest;
            })();

            v1.ThreadListResponse = (function() {

                var ThreadListResponse = function (properties) {
                    this.data = [];
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                ThreadListResponse.prototype.data = $util.emptyArray;
                ThreadListResponse.prototype.nextCursor = null;

                var $oneOfFields;

                // Virtual OneOf for proto3 optional field
                $Object.defineProperty(ThreadListResponse.prototype, "_nextCursor", {
                    get: $util.oneOfGetter($oneOfFields = ["nextCursor"]),
                    set: $util.oneOfSetter($oneOfFields)
                });

                ThreadListResponse.create = function(properties) {
                    return new ThreadListResponse(properties);
                };

                ThreadListResponse.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.data != null && message.data.length)
                        for (var i = 0; i < message.data.length; ++i)
                            $root.codexweb.v1.JsonValue.encode(message.data[i], writer.uint32(10).fork(), _depth + 1).ldelim();
                    if (message.nextCursor != null && $Object.hasOwnProperty.call(message, "nextCursor"))
                        writer.uint32(18).string(message.nextCursor);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                ThreadListResponse.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                ThreadListResponse.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.ThreadListResponse();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if (!(message.data && message.data.length))
                                    message.data = [];
                                message.data.push($root.codexweb.v1.JsonValue.decode(reader, reader.size(), $undefined, _depth + 1));
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                message.nextCursor = reader.stringVerify();
                                message._nextCursor = "nextCursor";
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                ThreadListResponse.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                ThreadListResponse.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    var properties = {};
                    if (message.data != null && $Object.hasOwnProperty.call(message, "data")) {
                        if (!$Array.isArray(message.data))
                            return "data: array expected";
                        for (var i = 0; i < message.data.length; ++i) {
                            var error = $root.codexweb.v1.JsonValue.verify(message.data[i], _depth + 1);
                            if (error)
                                return "data." + error;
                        }
                    }
                    if (message.nextCursor != null && $Object.hasOwnProperty.call(message, "nextCursor")) {
                        properties._nextCursor = 1;
                        if (!$util.isString(message.nextCursor))
                            return "nextCursor: string expected";
                    }
                    return null;
                };

                ThreadListResponse.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.ThreadListResponse)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.ThreadListResponse: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.ThreadListResponse();
                    if (object.data) {
                        if (!$Array.isArray(object.data))
                            throw $TypeError(".codexweb.v1.ThreadListResponse.data: array expected");
                        message.data = $Array(object.data.length);
                        for (var i = 0; i < object.data.length; ++i) {
                            if (!$util.isObject(object.data[i]))
                                throw $TypeError(".codexweb.v1.ThreadListResponse.data: object expected");
                            message.data[i] = $root.codexweb.v1.JsonValue.fromObject(object.data[i], _depth + 1);
                        }
                    }
                    if (object.nextCursor != null)
                        message.nextCursor = $String(object.nextCursor);
                    return message;
                };

                ThreadListResponse.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.arrays || options.defaults)
                        object.data = [];
                    if (message.data && message.data.length) {
                        object.data = $Array(message.data.length);
                        for (var j = 0; j < message.data.length; ++j)
                            object.data[j] = $root.codexweb.v1.JsonValue.toObject(message.data[j], options, _depth + 1);
                    }
                    if (message.nextCursor != null && $Object.hasOwnProperty.call(message, "nextCursor"))
                        object.nextCursor = message.nextCursor;
                    return object;
                };

                ThreadListResponse.prototype.toJSON = function() {
                    return ThreadListResponse.toObject(this, $protobuf.util.toJSONOptions);
                };

                ThreadListResponse.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.ThreadListResponse";
                };

                return ThreadListResponse;
            })();

            v1.ThreadQuestionsRequest = (function() {

                var ThreadQuestionsRequest = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                ThreadQuestionsRequest.prototype.threadId = "";

                ThreadQuestionsRequest.create = function(properties) {
                    return new ThreadQuestionsRequest(properties);
                };

                ThreadQuestionsRequest.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId") && message.threadId !== "")
                        writer.uint32(10).string(message.threadId);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                ThreadQuestionsRequest.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                ThreadQuestionsRequest.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.ThreadQuestionsRequest();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.threadId = value;
                                else
                                    delete message.threadId;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                ThreadQuestionsRequest.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                ThreadQuestionsRequest.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId"))
                        if (!$util.isString(message.threadId))
                            return "threadId: string expected";
                    return null;
                };

                ThreadQuestionsRequest.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.ThreadQuestionsRequest)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.ThreadQuestionsRequest: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.ThreadQuestionsRequest();
                    if (object.threadId != null)
                        if (typeof object.threadId !== "string" || object.threadId.length)
                            message.threadId = $String(object.threadId);
                    return message;
                };

                ThreadQuestionsRequest.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults)
                        object.threadId = "";
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId"))
                        object.threadId = message.threadId;
                    return object;
                };

                ThreadQuestionsRequest.prototype.toJSON = function() {
                    return ThreadQuestionsRequest.toObject(this, $protobuf.util.toJSONOptions);
                };

                ThreadQuestionsRequest.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.ThreadQuestionsRequest";
                };

                return ThreadQuestionsRequest;
            })();

            v1.ThreadQuestionsResponse = (function() {

                var ThreadQuestionsResponse = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                ThreadQuestionsResponse.prototype.threadId = "";
                ThreadQuestionsResponse.prototype.turnId = null;
                ThreadQuestionsResponse.prototype.pending = false;

                var $oneOfFields;

                // Virtual OneOf for proto3 optional field
                $Object.defineProperty(ThreadQuestionsResponse.prototype, "_turnId", {
                    get: $util.oneOfGetter($oneOfFields = ["turnId"]),
                    set: $util.oneOfSetter($oneOfFields)
                });

                ThreadQuestionsResponse.create = function(properties) {
                    return new ThreadQuestionsResponse(properties);
                };

                ThreadQuestionsResponse.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId") && message.threadId !== "")
                        writer.uint32(10).string(message.threadId);
                    if (message.turnId != null && $Object.hasOwnProperty.call(message, "turnId"))
                        writer.uint32(18).string(message.turnId);
                    if (message.pending != null && $Object.hasOwnProperty.call(message, "pending") && message.pending !== false)
                        writer.uint32(24).bool(message.pending);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                ThreadQuestionsResponse.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                ThreadQuestionsResponse.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.ThreadQuestionsResponse();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.threadId = value;
                                else
                                    delete message.threadId;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                message.turnId = reader.stringVerify();
                                message._turnId = "turnId";
                                continue;
                            }
                        case 3: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.bool())
                                    message.pending = value;
                                else
                                    delete message.pending;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                ThreadQuestionsResponse.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                ThreadQuestionsResponse.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    var properties = {};
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId"))
                        if (!$util.isString(message.threadId))
                            return "threadId: string expected";
                    if (message.turnId != null && $Object.hasOwnProperty.call(message, "turnId")) {
                        properties._turnId = 1;
                        if (!$util.isString(message.turnId))
                            return "turnId: string expected";
                    }
                    if (message.pending != null && $Object.hasOwnProperty.call(message, "pending"))
                        if (typeof message.pending !== "boolean")
                            return "pending: boolean expected";
                    return null;
                };

                ThreadQuestionsResponse.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.ThreadQuestionsResponse)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.ThreadQuestionsResponse: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.ThreadQuestionsResponse();
                    if (object.threadId != null)
                        if (typeof object.threadId !== "string" || object.threadId.length)
                            message.threadId = $String(object.threadId);
                    if (object.turnId != null)
                        message.turnId = $String(object.turnId);
                    if (object.pending != null)
                        if (object.pending)
                            message.pending = $Boolean(object.pending);
                    return message;
                };

                ThreadQuestionsResponse.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults) {
                        object.threadId = "";
                        object.pending = false;
                    }
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId"))
                        object.threadId = message.threadId;
                    if (message.turnId != null && $Object.hasOwnProperty.call(message, "turnId"))
                        object.turnId = message.turnId;
                    if (message.pending != null && $Object.hasOwnProperty.call(message, "pending"))
                        object.pending = message.pending;
                    return object;
                };

                ThreadQuestionsResponse.prototype.toJSON = function() {
                    return ThreadQuestionsResponse.toObject(this, $protobuf.util.toJSONOptions);
                };

                ThreadQuestionsResponse.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.ThreadQuestionsResponse";
                };

                return ThreadQuestionsResponse;
            })();

            v1.ThreadIdRequest = (function() {

                var ThreadIdRequest = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                ThreadIdRequest.prototype.threadId = "";

                ThreadIdRequest.create = function(properties) {
                    return new ThreadIdRequest(properties);
                };

                ThreadIdRequest.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId") && message.threadId !== "")
                        writer.uint32(10).string(message.threadId);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                ThreadIdRequest.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                ThreadIdRequest.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.ThreadIdRequest();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.threadId = value;
                                else
                                    delete message.threadId;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                ThreadIdRequest.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                ThreadIdRequest.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId"))
                        if (!$util.isString(message.threadId))
                            return "threadId: string expected";
                    return null;
                };

                ThreadIdRequest.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.ThreadIdRequest)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.ThreadIdRequest: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.ThreadIdRequest();
                    if (object.threadId != null)
                        if (typeof object.threadId !== "string" || object.threadId.length)
                            message.threadId = $String(object.threadId);
                    return message;
                };

                ThreadIdRequest.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults)
                        object.threadId = "";
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId"))
                        object.threadId = message.threadId;
                    return object;
                };

                ThreadIdRequest.prototype.toJSON = function() {
                    return ThreadIdRequest.toObject(this, $protobuf.util.toJSONOptions);
                };

                ThreadIdRequest.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.ThreadIdRequest";
                };

                return ThreadIdRequest;
            })();

            v1.HistoryRequest = (function() {

                var HistoryRequest = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                HistoryRequest.prototype.threadId = "";
                HistoryRequest.prototype.cursor = "";

                HistoryRequest.create = function(properties) {
                    return new HistoryRequest(properties);
                };

                HistoryRequest.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId") && message.threadId !== "")
                        writer.uint32(10).string(message.threadId);
                    if (message.cursor != null && $Object.hasOwnProperty.call(message, "cursor") && message.cursor !== "")
                        writer.uint32(18).string(message.cursor);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                HistoryRequest.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                HistoryRequest.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.HistoryRequest();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.threadId = value;
                                else
                                    delete message.threadId;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.cursor = value;
                                else
                                    delete message.cursor;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                HistoryRequest.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                HistoryRequest.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId"))
                        if (!$util.isString(message.threadId))
                            return "threadId: string expected";
                    if (message.cursor != null && $Object.hasOwnProperty.call(message, "cursor"))
                        if (!$util.isString(message.cursor))
                            return "cursor: string expected";
                    return null;
                };

                HistoryRequest.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.HistoryRequest)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.HistoryRequest: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.HistoryRequest();
                    if (object.threadId != null)
                        if (typeof object.threadId !== "string" || object.threadId.length)
                            message.threadId = $String(object.threadId);
                    if (object.cursor != null)
                        if (typeof object.cursor !== "string" || object.cursor.length)
                            message.cursor = $String(object.cursor);
                    return message;
                };

                HistoryRequest.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults) {
                        object.threadId = "";
                        object.cursor = "";
                    }
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId"))
                        object.threadId = message.threadId;
                    if (message.cursor != null && $Object.hasOwnProperty.call(message, "cursor"))
                        object.cursor = message.cursor;
                    return object;
                };

                HistoryRequest.prototype.toJSON = function() {
                    return HistoryRequest.toObject(this, $protobuf.util.toJSONOptions);
                };

                HistoryRequest.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.HistoryRequest";
                };

                return HistoryRequest;
            })();

            v1.HistoryRecord = (function() {

                var HistoryRecord = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                HistoryRecord.prototype.value = null;

                HistoryRecord.create = function(properties) {
                    return new HistoryRecord(properties);
                };

                HistoryRecord.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.value != null && $Object.hasOwnProperty.call(message, "value"))
                        $root.codexweb.v1.JsonValue.encode(message.value, writer.uint32(10).fork(), _depth + 1).ldelim();
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                HistoryRecord.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                HistoryRecord.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.HistoryRecord();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                message.value = $root.codexweb.v1.JsonValue.decode(reader, reader.size(), $undefined, _depth + 1, message.value);
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                HistoryRecord.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                HistoryRecord.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.value != null && $Object.hasOwnProperty.call(message, "value")) {
                        var error = $root.codexweb.v1.JsonValue.verify(message.value, _depth + 1);
                        if (error)
                            return "value." + error;
                    }
                    return null;
                };

                HistoryRecord.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.HistoryRecord)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.HistoryRecord: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.HistoryRecord();
                    if (object.value != null) {
                        if (!$util.isObject(object.value))
                            throw $TypeError(".codexweb.v1.HistoryRecord.value: object expected");
                        message.value = $root.codexweb.v1.JsonValue.fromObject(object.value, _depth + 1);
                    }
                    return message;
                };

                HistoryRecord.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults)
                        object.value = null;
                    if (message.value != null && $Object.hasOwnProperty.call(message, "value"))
                        object.value = $root.codexweb.v1.JsonValue.toObject(message.value, options, _depth + 1);
                    return object;
                };

                HistoryRecord.prototype.toJSON = function() {
                    return HistoryRecord.toObject(this, $protobuf.util.toJSONOptions);
                };

                HistoryRecord.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.HistoryRecord";
                };

                return HistoryRecord;
            })();

            v1.HistoryFragment = (function() {

                var HistoryFragment = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                HistoryFragment.prototype.data = $util.newBuffer([]);

                HistoryFragment.create = function(properties) {
                    return new HistoryFragment(properties);
                };

                HistoryFragment.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.data != null && $Object.hasOwnProperty.call(message, "data") && message.data.length)
                        writer.uint32(10).bytes(message.data);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                HistoryFragment.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                HistoryFragment.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.HistoryFragment();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.bytes()).length)
                                    message.data = value;
                                else
                                    delete message.data;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                HistoryFragment.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                HistoryFragment.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.data != null && $Object.hasOwnProperty.call(message, "data"))
                        if (!(message.data && typeof message.data.length === "number" || $util.isString(message.data)))
                            return "data: buffer expected";
                    return null;
                };

                HistoryFragment.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.HistoryFragment)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.HistoryFragment: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.HistoryFragment();
                    if (object.data != null)
                        if (object.data.length)
                            if (typeof object.data === "string")
                                $util.base64.decode(object.data, message.data = $util.newBuffer($util.base64.length(object.data)), 0);
                            else if (object.data.length >= 0)
                                message.data = object.data;
                    return message;
                };

                HistoryFragment.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults)
                        if (options.bytes === $String)
                            object.data = "";
                        else {
                            object.data = [];
                            if (options.bytes !== $Array)
                                object.data = $util.newBuffer(object.data);
                        }
                    if (message.data != null && $Object.hasOwnProperty.call(message, "data"))
                        object.data = options.bytes === $String ? $util.base64.encode(message.data, 0, message.data.length) : options.bytes === $Array ? $Array.prototype.slice.call(message.data) : message.data;
                    return object;
                };

                HistoryFragment.prototype.toJSON = function() {
                    return HistoryFragment.toObject(this, $protobuf.util.toJSONOptions);
                };

                HistoryFragment.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.HistoryFragment";
                };

                return HistoryFragment;
            })();

            v1.HistoryReset = (function() {

                var HistoryReset = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                HistoryReset.prototype.cursor = "";

                HistoryReset.create = function(properties) {
                    return new HistoryReset(properties);
                };

                HistoryReset.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.cursor != null && $Object.hasOwnProperty.call(message, "cursor") && message.cursor !== "")
                        writer.uint32(10).string(message.cursor);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                HistoryReset.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                HistoryReset.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.HistoryReset();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.cursor = value;
                                else
                                    delete message.cursor;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                HistoryReset.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                HistoryReset.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.cursor != null && $Object.hasOwnProperty.call(message, "cursor"))
                        if (!$util.isString(message.cursor))
                            return "cursor: string expected";
                    return null;
                };

                HistoryReset.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.HistoryReset)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.HistoryReset: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.HistoryReset();
                    if (object.cursor != null)
                        if (typeof object.cursor !== "string" || object.cursor.length)
                            message.cursor = $String(object.cursor);
                    return message;
                };

                HistoryReset.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults)
                        object.cursor = "";
                    if (message.cursor != null && $Object.hasOwnProperty.call(message, "cursor"))
                        object.cursor = message.cursor;
                    return object;
                };

                HistoryReset.prototype.toJSON = function() {
                    return HistoryReset.toObject(this, $protobuf.util.toJSONOptions);
                };

                HistoryReset.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.HistoryReset";
                };

                return HistoryReset;
            })();

            v1.HistoryHeader = (function() {

                var HistoryHeader = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                HistoryHeader.prototype.nextCursor = null;
                HistoryHeader.prototype.reset = false;

                var $oneOfFields;

                // Virtual OneOf for proto3 optional field
                $Object.defineProperty(HistoryHeader.prototype, "_nextCursor", {
                    get: $util.oneOfGetter($oneOfFields = ["nextCursor"]),
                    set: $util.oneOfSetter($oneOfFields)
                });

                HistoryHeader.create = function(properties) {
                    return new HistoryHeader(properties);
                };

                HistoryHeader.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.nextCursor != null && $Object.hasOwnProperty.call(message, "nextCursor"))
                        writer.uint32(10).string(message.nextCursor);
                    if (message.reset != null && $Object.hasOwnProperty.call(message, "reset") && message.reset !== false)
                        writer.uint32(16).bool(message.reset);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                HistoryHeader.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                HistoryHeader.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.HistoryHeader();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                message.nextCursor = reader.stringVerify();
                                message._nextCursor = "nextCursor";
                                continue;
                            }
                        case 2: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.bool())
                                    message.reset = value;
                                else
                                    delete message.reset;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                HistoryHeader.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                HistoryHeader.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    var properties = {};
                    if (message.nextCursor != null && $Object.hasOwnProperty.call(message, "nextCursor")) {
                        properties._nextCursor = 1;
                        if (!$util.isString(message.nextCursor))
                            return "nextCursor: string expected";
                    }
                    if (message.reset != null && $Object.hasOwnProperty.call(message, "reset"))
                        if (typeof message.reset !== "boolean")
                            return "reset: boolean expected";
                    return null;
                };

                HistoryHeader.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.HistoryHeader)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.HistoryHeader: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.HistoryHeader();
                    if (object.nextCursor != null)
                        message.nextCursor = $String(object.nextCursor);
                    if (object.reset != null)
                        if (object.reset)
                            message.reset = $Boolean(object.reset);
                    return message;
                };

                HistoryHeader.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults)
                        object.reset = false;
                    if (message.nextCursor != null && $Object.hasOwnProperty.call(message, "nextCursor"))
                        object.nextCursor = message.nextCursor;
                    if (message.reset != null && $Object.hasOwnProperty.call(message, "reset"))
                        object.reset = message.reset;
                    return object;
                };

                HistoryHeader.prototype.toJSON = function() {
                    return HistoryHeader.toObject(this, $protobuf.util.toJSONOptions);
                };

                HistoryHeader.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.HistoryHeader";
                };

                return HistoryHeader;
            })();

            v1.HistoryStreamRecord = (function() {

                var HistoryStreamRecord = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                HistoryStreamRecord.prototype.fragment = null;
                HistoryStreamRecord.prototype.reset = null;
                HistoryStreamRecord.prototype.error = null;
                HistoryStreamRecord.prototype.complete = null;
                HistoryStreamRecord.prototype.header = null;

                var $oneOfFields;

                $Object.defineProperty(HistoryStreamRecord.prototype, "record", {
                    get: $util.oneOfGetter($oneOfFields = ["fragment", "reset", "error", "complete", "header"]),
                    set: $util.oneOfSetter($oneOfFields)
                });

                HistoryStreamRecord.create = function(properties) {
                    return new HistoryStreamRecord(properties);
                };

                HistoryStreamRecord.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.fragment != null && $Object.hasOwnProperty.call(message, "fragment"))
                        $root.codexweb.v1.HistoryFragment.encode(message.fragment, writer.uint32(10).fork(), _depth + 1).ldelim();
                    if (message.reset != null && $Object.hasOwnProperty.call(message, "reset"))
                        $root.codexweb.v1.HistoryReset.encode(message.reset, writer.uint32(18).fork(), _depth + 1).ldelim();
                    if (message.error != null && $Object.hasOwnProperty.call(message, "error"))
                        $root.codexweb.v1.ApiError.encode(message.error, writer.uint32(26).fork(), _depth + 1).ldelim();
                    if (message.complete != null && $Object.hasOwnProperty.call(message, "complete"))
                        $root.codexweb.v1.Empty.encode(message.complete, writer.uint32(34).fork(), _depth + 1).ldelim();
                    if (message.header != null && $Object.hasOwnProperty.call(message, "header"))
                        $root.codexweb.v1.HistoryHeader.encode(message.header, writer.uint32(42).fork(), _depth + 1).ldelim();
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                HistoryStreamRecord.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                HistoryStreamRecord.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.HistoryStreamRecord();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                message.fragment = $root.codexweb.v1.HistoryFragment.decode(reader, reader.size(), $undefined, _depth + 1, message.fragment);
                                message.record = "fragment";
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                message.reset = $root.codexweb.v1.HistoryReset.decode(reader, reader.size(), $undefined, _depth + 1, message.reset);
                                message.record = "reset";
                                continue;
                            }
                        case 3: {
                                if (wireType !== 2)
                                    break;
                                message.error = $root.codexweb.v1.ApiError.decode(reader, reader.size(), $undefined, _depth + 1, message.error);
                                message.record = "error";
                                continue;
                            }
                        case 4: {
                                if (wireType !== 2)
                                    break;
                                message.complete = $root.codexweb.v1.Empty.decode(reader, reader.size(), $undefined, _depth + 1, message.complete);
                                message.record = "complete";
                                continue;
                            }
                        case 5: {
                                if (wireType !== 2)
                                    break;
                                message.header = $root.codexweb.v1.HistoryHeader.decode(reader, reader.size(), $undefined, _depth + 1, message.header);
                                message.record = "header";
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                HistoryStreamRecord.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                HistoryStreamRecord.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    var properties = {};
                    if (message.fragment != null && $Object.hasOwnProperty.call(message, "fragment")) {
                        properties.record = 1;
                        {
                            var error = $root.codexweb.v1.HistoryFragment.verify(message.fragment, _depth + 1);
                            if (error)
                                return "fragment." + error;
                        }
                    }
                    if (message.reset != null && $Object.hasOwnProperty.call(message, "reset")) {
                        if (properties.record === 1)
                            return "record: multiple values";
                        properties.record = 1;
                        {
                            var error = $root.codexweb.v1.HistoryReset.verify(message.reset, _depth + 1);
                            if (error)
                                return "reset." + error;
                        }
                    }
                    if (message.error != null && $Object.hasOwnProperty.call(message, "error")) {
                        if (properties.record === 1)
                            return "record: multiple values";
                        properties.record = 1;
                        {
                            var error = $root.codexweb.v1.ApiError.verify(message.error, _depth + 1);
                            if (error)
                                return "error." + error;
                        }
                    }
                    if (message.complete != null && $Object.hasOwnProperty.call(message, "complete")) {
                        if (properties.record === 1)
                            return "record: multiple values";
                        properties.record = 1;
                        {
                            var error = $root.codexweb.v1.Empty.verify(message.complete, _depth + 1);
                            if (error)
                                return "complete." + error;
                        }
                    }
                    if (message.header != null && $Object.hasOwnProperty.call(message, "header")) {
                        if (properties.record === 1)
                            return "record: multiple values";
                        properties.record = 1;
                        {
                            var error = $root.codexweb.v1.HistoryHeader.verify(message.header, _depth + 1);
                            if (error)
                                return "header." + error;
                        }
                    }
                    return null;
                };

                HistoryStreamRecord.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.HistoryStreamRecord)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.HistoryStreamRecord: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.HistoryStreamRecord();
                    if (object.fragment != null) {
                        if (!$util.isObject(object.fragment))
                            throw $TypeError(".codexweb.v1.HistoryStreamRecord.fragment: object expected");
                        message.fragment = $root.codexweb.v1.HistoryFragment.fromObject(object.fragment, _depth + 1);
                    }
                    if (object.reset != null) {
                        if (!$util.isObject(object.reset))
                            throw $TypeError(".codexweb.v1.HistoryStreamRecord.reset: object expected");
                        message.reset = $root.codexweb.v1.HistoryReset.fromObject(object.reset, _depth + 1);
                    }
                    if (object.error != null) {
                        if (!$util.isObject(object.error))
                            throw $TypeError(".codexweb.v1.HistoryStreamRecord.error: object expected");
                        message.error = $root.codexweb.v1.ApiError.fromObject(object.error, _depth + 1);
                    }
                    if (object.complete != null) {
                        if (!$util.isObject(object.complete))
                            throw $TypeError(".codexweb.v1.HistoryStreamRecord.complete: object expected");
                        message.complete = $root.codexweb.v1.Empty.fromObject(object.complete, _depth + 1);
                    }
                    if (object.header != null) {
                        if (!$util.isObject(object.header))
                            throw $TypeError(".codexweb.v1.HistoryStreamRecord.header: object expected");
                        message.header = $root.codexweb.v1.HistoryHeader.fromObject(object.header, _depth + 1);
                    }
                    return message;
                };

                HistoryStreamRecord.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (message.fragment != null && $Object.hasOwnProperty.call(message, "fragment")) {
                        object.fragment = $root.codexweb.v1.HistoryFragment.toObject(message.fragment, options, _depth + 1);
                        if (options.oneofs)
                            object.record = "fragment";
                    }
                    if (message.reset != null && $Object.hasOwnProperty.call(message, "reset")) {
                        object.reset = $root.codexweb.v1.HistoryReset.toObject(message.reset, options, _depth + 1);
                        if (options.oneofs)
                            object.record = "reset";
                    }
                    if (message.error != null && $Object.hasOwnProperty.call(message, "error")) {
                        object.error = $root.codexweb.v1.ApiError.toObject(message.error, options, _depth + 1);
                        if (options.oneofs)
                            object.record = "error";
                    }
                    if (message.complete != null && $Object.hasOwnProperty.call(message, "complete")) {
                        object.complete = $root.codexweb.v1.Empty.toObject(message.complete, options, _depth + 1);
                        if (options.oneofs)
                            object.record = "complete";
                    }
                    if (message.header != null && $Object.hasOwnProperty.call(message, "header")) {
                        object.header = $root.codexweb.v1.HistoryHeader.toObject(message.header, options, _depth + 1);
                        if (options.oneofs)
                            object.record = "header";
                    }
                    return object;
                };

                HistoryStreamRecord.prototype.toJSON = function() {
                    return HistoryStreamRecord.toObject(this, $protobuf.util.toJSONOptions);
                };

                HistoryStreamRecord.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.HistoryStreamRecord";
                };

                return HistoryStreamRecord;
            })();

            v1.SearchRequest = (function() {

                var SearchRequest = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                SearchRequest.prototype.q = "";
                SearchRequest.prototype.sort = "";
                SearchRequest.prototype.from = null;
                SearchRequest.prototype.to = null;
                SearchRequest.prototype.timezone = "";
                SearchRequest.prototype.limit = null;

                var $oneOfFields;

                // Virtual OneOf for proto3 optional field
                $Object.defineProperty(SearchRequest.prototype, "_from", {
                    get: $util.oneOfGetter($oneOfFields = ["from"]),
                    set: $util.oneOfSetter($oneOfFields)
                });

                // Virtual OneOf for proto3 optional field
                $Object.defineProperty(SearchRequest.prototype, "_to", {
                    get: $util.oneOfGetter($oneOfFields = ["to"]),
                    set: $util.oneOfSetter($oneOfFields)
                });

                // Virtual OneOf for proto3 optional field
                $Object.defineProperty(SearchRequest.prototype, "_limit", {
                    get: $util.oneOfGetter($oneOfFields = ["limit"]),
                    set: $util.oneOfSetter($oneOfFields)
                });

                SearchRequest.create = function(properties) {
                    return new SearchRequest(properties);
                };

                SearchRequest.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.q != null && $Object.hasOwnProperty.call(message, "q") && message.q !== "")
                        writer.uint32(10).string(message.q);
                    if (message.sort != null && $Object.hasOwnProperty.call(message, "sort") && message.sort !== "")
                        writer.uint32(18).string(message.sort);
                    if (message.from != null && $Object.hasOwnProperty.call(message, "from"))
                        writer.uint32(26).string(message.from);
                    if (message.to != null && $Object.hasOwnProperty.call(message, "to"))
                        writer.uint32(34).string(message.to);
                    if (message.timezone != null && $Object.hasOwnProperty.call(message, "timezone") && message.timezone !== "")
                        writer.uint32(42).string(message.timezone);
                    if (message.limit != null && $Object.hasOwnProperty.call(message, "limit"))
                        writer.uint32(48).uint32(message.limit);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                SearchRequest.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                SearchRequest.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.SearchRequest();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.q = value;
                                else
                                    delete message.q;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.sort = value;
                                else
                                    delete message.sort;
                                continue;
                            }
                        case 3: {
                                if (wireType !== 2)
                                    break;
                                message.from = reader.stringVerify();
                                message._from = "from";
                                continue;
                            }
                        case 4: {
                                if (wireType !== 2)
                                    break;
                                message.to = reader.stringVerify();
                                message._to = "to";
                                continue;
                            }
                        case 5: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.timezone = value;
                                else
                                    delete message.timezone;
                                continue;
                            }
                        case 6: {
                                if (wireType !== 0)
                                    break;
                                message.limit = reader.uint32();
                                message._limit = "limit";
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                SearchRequest.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                SearchRequest.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    var properties = {};
                    if (message.q != null && $Object.hasOwnProperty.call(message, "q"))
                        if (!$util.isString(message.q))
                            return "q: string expected";
                    if (message.sort != null && $Object.hasOwnProperty.call(message, "sort"))
                        if (!$util.isString(message.sort))
                            return "sort: string expected";
                    if (message.from != null && $Object.hasOwnProperty.call(message, "from")) {
                        properties._from = 1;
                        if (!$util.isString(message.from))
                            return "from: string expected";
                    }
                    if (message.to != null && $Object.hasOwnProperty.call(message, "to")) {
                        properties._to = 1;
                        if (!$util.isString(message.to))
                            return "to: string expected";
                    }
                    if (message.timezone != null && $Object.hasOwnProperty.call(message, "timezone"))
                        if (!$util.isString(message.timezone))
                            return "timezone: string expected";
                    if (message.limit != null && $Object.hasOwnProperty.call(message, "limit")) {
                        properties._limit = 1;
                        if (!$util.isInteger(message.limit))
                            return "limit: integer expected";
                    }
                    return null;
                };

                SearchRequest.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.SearchRequest)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.SearchRequest: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.SearchRequest();
                    if (object.q != null)
                        if (typeof object.q !== "string" || object.q.length)
                            message.q = $String(object.q);
                    if (object.sort != null)
                        if (typeof object.sort !== "string" || object.sort.length)
                            message.sort = $String(object.sort);
                    if (object.from != null)
                        message.from = $String(object.from);
                    if (object.to != null)
                        message.to = $String(object.to);
                    if (object.timezone != null)
                        if (typeof object.timezone !== "string" || object.timezone.length)
                            message.timezone = $String(object.timezone);
                    if (object.limit != null)
                        message.limit = object.limit >>> 0;
                    return message;
                };

                SearchRequest.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults) {
                        object.q = "";
                        object.sort = "";
                        object.timezone = "";
                    }
                    if (message.q != null && $Object.hasOwnProperty.call(message, "q"))
                        object.q = message.q;
                    if (message.sort != null && $Object.hasOwnProperty.call(message, "sort"))
                        object.sort = message.sort;
                    if (message.from != null && $Object.hasOwnProperty.call(message, "from"))
                        object.from = message.from;
                    if (message.to != null && $Object.hasOwnProperty.call(message, "to"))
                        object.to = message.to;
                    if (message.timezone != null && $Object.hasOwnProperty.call(message, "timezone"))
                        object.timezone = message.timezone;
                    if (message.limit != null && $Object.hasOwnProperty.call(message, "limit"))
                        object.limit = message.limit;
                    return object;
                };

                SearchRequest.prototype.toJSON = function() {
                    return SearchRequest.toObject(this, $protobuf.util.toJSONOptions);
                };

                SearchRequest.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.SearchRequest";
                };

                return SearchRequest;
            })();

            v1.SearchMatch = (function() {

                var SearchMatch = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                SearchMatch.prototype.threadId = "";
                SearchMatch.prototype.turnId = "";
                SearchMatch.prototype.itemId = "";
                SearchMatch.prototype.messageId = "";
                SearchMatch.prototype.threadTitle = "";
                SearchMatch.prototype.title = "";
                SearchMatch.prototype.role = "";
                SearchMatch.prototype.snippet = "";
                SearchMatch.prototype.matchedText = "";
                SearchMatch.prototype.timestamp = "";
                SearchMatch.prototype.createdAt = "";
                SearchMatch.prototype.timestampSource = "";
                SearchMatch.prototype.dateSource = "";

                SearchMatch.create = function(properties) {
                    return new SearchMatch(properties);
                };

                SearchMatch.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId") && message.threadId !== "")
                        writer.uint32(10).string(message.threadId);
                    if (message.turnId != null && $Object.hasOwnProperty.call(message, "turnId") && message.turnId !== "")
                        writer.uint32(18).string(message.turnId);
                    if (message.itemId != null && $Object.hasOwnProperty.call(message, "itemId") && message.itemId !== "")
                        writer.uint32(26).string(message.itemId);
                    if (message.messageId != null && $Object.hasOwnProperty.call(message, "messageId") && message.messageId !== "")
                        writer.uint32(34).string(message.messageId);
                    if (message.threadTitle != null && $Object.hasOwnProperty.call(message, "threadTitle") && message.threadTitle !== "")
                        writer.uint32(42).string(message.threadTitle);
                    if (message.title != null && $Object.hasOwnProperty.call(message, "title") && message.title !== "")
                        writer.uint32(50).string(message.title);
                    if (message.role != null && $Object.hasOwnProperty.call(message, "role") && message.role !== "")
                        writer.uint32(58).string(message.role);
                    if (message.snippet != null && $Object.hasOwnProperty.call(message, "snippet") && message.snippet !== "")
                        writer.uint32(66).string(message.snippet);
                    if (message.matchedText != null && $Object.hasOwnProperty.call(message, "matchedText") && message.matchedText !== "")
                        writer.uint32(74).string(message.matchedText);
                    if (message.timestamp != null && $Object.hasOwnProperty.call(message, "timestamp") && message.timestamp !== "")
                        writer.uint32(82).string(message.timestamp);
                    if (message.createdAt != null && $Object.hasOwnProperty.call(message, "createdAt") && message.createdAt !== "")
                        writer.uint32(90).string(message.createdAt);
                    if (message.timestampSource != null && $Object.hasOwnProperty.call(message, "timestampSource") && message.timestampSource !== "")
                        writer.uint32(98).string(message.timestampSource);
                    if (message.dateSource != null && $Object.hasOwnProperty.call(message, "dateSource") && message.dateSource !== "")
                        writer.uint32(106).string(message.dateSource);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                SearchMatch.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                SearchMatch.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.SearchMatch();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.threadId = value;
                                else
                                    delete message.threadId;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.turnId = value;
                                else
                                    delete message.turnId;
                                continue;
                            }
                        case 3: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.itemId = value;
                                else
                                    delete message.itemId;
                                continue;
                            }
                        case 4: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.messageId = value;
                                else
                                    delete message.messageId;
                                continue;
                            }
                        case 5: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.threadTitle = value;
                                else
                                    delete message.threadTitle;
                                continue;
                            }
                        case 6: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.title = value;
                                else
                                    delete message.title;
                                continue;
                            }
                        case 7: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.role = value;
                                else
                                    delete message.role;
                                continue;
                            }
                        case 8: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.snippet = value;
                                else
                                    delete message.snippet;
                                continue;
                            }
                        case 9: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.matchedText = value;
                                else
                                    delete message.matchedText;
                                continue;
                            }
                        case 10: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.timestamp = value;
                                else
                                    delete message.timestamp;
                                continue;
                            }
                        case 11: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.createdAt = value;
                                else
                                    delete message.createdAt;
                                continue;
                            }
                        case 12: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.timestampSource = value;
                                else
                                    delete message.timestampSource;
                                continue;
                            }
                        case 13: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.dateSource = value;
                                else
                                    delete message.dateSource;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                SearchMatch.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                SearchMatch.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId"))
                        if (!$util.isString(message.threadId))
                            return "threadId: string expected";
                    if (message.turnId != null && $Object.hasOwnProperty.call(message, "turnId"))
                        if (!$util.isString(message.turnId))
                            return "turnId: string expected";
                    if (message.itemId != null && $Object.hasOwnProperty.call(message, "itemId"))
                        if (!$util.isString(message.itemId))
                            return "itemId: string expected";
                    if (message.messageId != null && $Object.hasOwnProperty.call(message, "messageId"))
                        if (!$util.isString(message.messageId))
                            return "messageId: string expected";
                    if (message.threadTitle != null && $Object.hasOwnProperty.call(message, "threadTitle"))
                        if (!$util.isString(message.threadTitle))
                            return "threadTitle: string expected";
                    if (message.title != null && $Object.hasOwnProperty.call(message, "title"))
                        if (!$util.isString(message.title))
                            return "title: string expected";
                    if (message.role != null && $Object.hasOwnProperty.call(message, "role"))
                        if (!$util.isString(message.role))
                            return "role: string expected";
                    if (message.snippet != null && $Object.hasOwnProperty.call(message, "snippet"))
                        if (!$util.isString(message.snippet))
                            return "snippet: string expected";
                    if (message.matchedText != null && $Object.hasOwnProperty.call(message, "matchedText"))
                        if (!$util.isString(message.matchedText))
                            return "matchedText: string expected";
                    if (message.timestamp != null && $Object.hasOwnProperty.call(message, "timestamp"))
                        if (!$util.isString(message.timestamp))
                            return "timestamp: string expected";
                    if (message.createdAt != null && $Object.hasOwnProperty.call(message, "createdAt"))
                        if (!$util.isString(message.createdAt))
                            return "createdAt: string expected";
                    if (message.timestampSource != null && $Object.hasOwnProperty.call(message, "timestampSource"))
                        if (!$util.isString(message.timestampSource))
                            return "timestampSource: string expected";
                    if (message.dateSource != null && $Object.hasOwnProperty.call(message, "dateSource"))
                        if (!$util.isString(message.dateSource))
                            return "dateSource: string expected";
                    return null;
                };

                SearchMatch.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.SearchMatch)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.SearchMatch: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.SearchMatch();
                    if (object.threadId != null)
                        if (typeof object.threadId !== "string" || object.threadId.length)
                            message.threadId = $String(object.threadId);
                    if (object.turnId != null)
                        if (typeof object.turnId !== "string" || object.turnId.length)
                            message.turnId = $String(object.turnId);
                    if (object.itemId != null)
                        if (typeof object.itemId !== "string" || object.itemId.length)
                            message.itemId = $String(object.itemId);
                    if (object.messageId != null)
                        if (typeof object.messageId !== "string" || object.messageId.length)
                            message.messageId = $String(object.messageId);
                    if (object.threadTitle != null)
                        if (typeof object.threadTitle !== "string" || object.threadTitle.length)
                            message.threadTitle = $String(object.threadTitle);
                    if (object.title != null)
                        if (typeof object.title !== "string" || object.title.length)
                            message.title = $String(object.title);
                    if (object.role != null)
                        if (typeof object.role !== "string" || object.role.length)
                            message.role = $String(object.role);
                    if (object.snippet != null)
                        if (typeof object.snippet !== "string" || object.snippet.length)
                            message.snippet = $String(object.snippet);
                    if (object.matchedText != null)
                        if (typeof object.matchedText !== "string" || object.matchedText.length)
                            message.matchedText = $String(object.matchedText);
                    if (object.timestamp != null)
                        if (typeof object.timestamp !== "string" || object.timestamp.length)
                            message.timestamp = $String(object.timestamp);
                    if (object.createdAt != null)
                        if (typeof object.createdAt !== "string" || object.createdAt.length)
                            message.createdAt = $String(object.createdAt);
                    if (object.timestampSource != null)
                        if (typeof object.timestampSource !== "string" || object.timestampSource.length)
                            message.timestampSource = $String(object.timestampSource);
                    if (object.dateSource != null)
                        if (typeof object.dateSource !== "string" || object.dateSource.length)
                            message.dateSource = $String(object.dateSource);
                    return message;
                };

                SearchMatch.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults) {
                        object.threadId = "";
                        object.turnId = "";
                        object.itemId = "";
                        object.messageId = "";
                        object.threadTitle = "";
                        object.title = "";
                        object.role = "";
                        object.snippet = "";
                        object.matchedText = "";
                        object.timestamp = "";
                        object.createdAt = "";
                        object.timestampSource = "";
                        object.dateSource = "";
                    }
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId"))
                        object.threadId = message.threadId;
                    if (message.turnId != null && $Object.hasOwnProperty.call(message, "turnId"))
                        object.turnId = message.turnId;
                    if (message.itemId != null && $Object.hasOwnProperty.call(message, "itemId"))
                        object.itemId = message.itemId;
                    if (message.messageId != null && $Object.hasOwnProperty.call(message, "messageId"))
                        object.messageId = message.messageId;
                    if (message.threadTitle != null && $Object.hasOwnProperty.call(message, "threadTitle"))
                        object.threadTitle = message.threadTitle;
                    if (message.title != null && $Object.hasOwnProperty.call(message, "title"))
                        object.title = message.title;
                    if (message.role != null && $Object.hasOwnProperty.call(message, "role"))
                        object.role = message.role;
                    if (message.snippet != null && $Object.hasOwnProperty.call(message, "snippet"))
                        object.snippet = message.snippet;
                    if (message.matchedText != null && $Object.hasOwnProperty.call(message, "matchedText"))
                        object.matchedText = message.matchedText;
                    if (message.timestamp != null && $Object.hasOwnProperty.call(message, "timestamp"))
                        object.timestamp = message.timestamp;
                    if (message.createdAt != null && $Object.hasOwnProperty.call(message, "createdAt"))
                        object.createdAt = message.createdAt;
                    if (message.timestampSource != null && $Object.hasOwnProperty.call(message, "timestampSource"))
                        object.timestampSource = message.timestampSource;
                    if (message.dateSource != null && $Object.hasOwnProperty.call(message, "dateSource"))
                        object.dateSource = message.dateSource;
                    return object;
                };

                SearchMatch.prototype.toJSON = function() {
                    return SearchMatch.toObject(this, $protobuf.util.toJSONOptions);
                };

                SearchMatch.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.SearchMatch";
                };

                return SearchMatch;
            })();

            v1.SearchProgress = (function() {

                var SearchProgress = function (properties) {
                    this.results = [];
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                SearchProgress.prototype.results = $util.emptyArray;
                SearchProgress.prototype.total = 0;
                SearchProgress.prototype.truncated = false;
                SearchProgress.prototype.partial = false;
                SearchProgress.prototype.skippedThreads = 0;
                SearchProgress.prototype.scannedThreads = 0;
                SearchProgress.prototype.totalThreads = 0;
                SearchProgress.prototype.done = false;
                SearchProgress.prototype.timezone = "";

                SearchProgress.create = function(properties) {
                    return new SearchProgress(properties);
                };

                SearchProgress.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.results != null && message.results.length)
                        for (var i = 0; i < message.results.length; ++i)
                            $root.codexweb.v1.SearchMatch.encode(message.results[i], writer.uint32(10).fork(), _depth + 1).ldelim();
                    if (message.total != null && $Object.hasOwnProperty.call(message, "total") && message.total !== 0)
                        writer.uint32(16).uint32(message.total);
                    if (message.truncated != null && $Object.hasOwnProperty.call(message, "truncated") && message.truncated !== false)
                        writer.uint32(24).bool(message.truncated);
                    if (message.partial != null && $Object.hasOwnProperty.call(message, "partial") && message.partial !== false)
                        writer.uint32(32).bool(message.partial);
                    if (message.skippedThreads != null && $Object.hasOwnProperty.call(message, "skippedThreads") && message.skippedThreads !== 0)
                        writer.uint32(40).uint32(message.skippedThreads);
                    if (message.scannedThreads != null && $Object.hasOwnProperty.call(message, "scannedThreads") && message.scannedThreads !== 0)
                        writer.uint32(48).uint32(message.scannedThreads);
                    if (message.totalThreads != null && $Object.hasOwnProperty.call(message, "totalThreads") && message.totalThreads !== 0)
                        writer.uint32(56).uint32(message.totalThreads);
                    if (message.done != null && $Object.hasOwnProperty.call(message, "done") && message.done !== false)
                        writer.uint32(64).bool(message.done);
                    if (message.timezone != null && $Object.hasOwnProperty.call(message, "timezone") && message.timezone !== "")
                        writer.uint32(74).string(message.timezone);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                SearchProgress.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                SearchProgress.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.SearchProgress();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if (!(message.results && message.results.length))
                                    message.results = [];
                                message.results.push($root.codexweb.v1.SearchMatch.decode(reader, reader.size(), $undefined, _depth + 1));
                                continue;
                            }
                        case 2: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.uint32())
                                    message.total = value;
                                else
                                    delete message.total;
                                continue;
                            }
                        case 3: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.bool())
                                    message.truncated = value;
                                else
                                    delete message.truncated;
                                continue;
                            }
                        case 4: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.bool())
                                    message.partial = value;
                                else
                                    delete message.partial;
                                continue;
                            }
                        case 5: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.uint32())
                                    message.skippedThreads = value;
                                else
                                    delete message.skippedThreads;
                                continue;
                            }
                        case 6: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.uint32())
                                    message.scannedThreads = value;
                                else
                                    delete message.scannedThreads;
                                continue;
                            }
                        case 7: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.uint32())
                                    message.totalThreads = value;
                                else
                                    delete message.totalThreads;
                                continue;
                            }
                        case 8: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.bool())
                                    message.done = value;
                                else
                                    delete message.done;
                                continue;
                            }
                        case 9: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.timezone = value;
                                else
                                    delete message.timezone;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                SearchProgress.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                SearchProgress.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.results != null && $Object.hasOwnProperty.call(message, "results")) {
                        if (!$Array.isArray(message.results))
                            return "results: array expected";
                        for (var i = 0; i < message.results.length; ++i) {
                            var error = $root.codexweb.v1.SearchMatch.verify(message.results[i], _depth + 1);
                            if (error)
                                return "results." + error;
                        }
                    }
                    if (message.total != null && $Object.hasOwnProperty.call(message, "total"))
                        if (!$util.isInteger(message.total))
                            return "total: integer expected";
                    if (message.truncated != null && $Object.hasOwnProperty.call(message, "truncated"))
                        if (typeof message.truncated !== "boolean")
                            return "truncated: boolean expected";
                    if (message.partial != null && $Object.hasOwnProperty.call(message, "partial"))
                        if (typeof message.partial !== "boolean")
                            return "partial: boolean expected";
                    if (message.skippedThreads != null && $Object.hasOwnProperty.call(message, "skippedThreads"))
                        if (!$util.isInteger(message.skippedThreads))
                            return "skippedThreads: integer expected";
                    if (message.scannedThreads != null && $Object.hasOwnProperty.call(message, "scannedThreads"))
                        if (!$util.isInteger(message.scannedThreads))
                            return "scannedThreads: integer expected";
                    if (message.totalThreads != null && $Object.hasOwnProperty.call(message, "totalThreads"))
                        if (!$util.isInteger(message.totalThreads))
                            return "totalThreads: integer expected";
                    if (message.done != null && $Object.hasOwnProperty.call(message, "done"))
                        if (typeof message.done !== "boolean")
                            return "done: boolean expected";
                    if (message.timezone != null && $Object.hasOwnProperty.call(message, "timezone"))
                        if (!$util.isString(message.timezone))
                            return "timezone: string expected";
                    return null;
                };

                SearchProgress.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.SearchProgress)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.SearchProgress: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.SearchProgress();
                    if (object.results) {
                        if (!$Array.isArray(object.results))
                            throw $TypeError(".codexweb.v1.SearchProgress.results: array expected");
                        message.results = $Array(object.results.length);
                        for (var i = 0; i < object.results.length; ++i) {
                            if (!$util.isObject(object.results[i]))
                                throw $TypeError(".codexweb.v1.SearchProgress.results: object expected");
                            message.results[i] = $root.codexweb.v1.SearchMatch.fromObject(object.results[i], _depth + 1);
                        }
                    }
                    if (object.total != null)
                        if ($Number(object.total) !== 0)
                            message.total = object.total >>> 0;
                    if (object.truncated != null)
                        if (object.truncated)
                            message.truncated = $Boolean(object.truncated);
                    if (object.partial != null)
                        if (object.partial)
                            message.partial = $Boolean(object.partial);
                    if (object.skippedThreads != null)
                        if ($Number(object.skippedThreads) !== 0)
                            message.skippedThreads = object.skippedThreads >>> 0;
                    if (object.scannedThreads != null)
                        if ($Number(object.scannedThreads) !== 0)
                            message.scannedThreads = object.scannedThreads >>> 0;
                    if (object.totalThreads != null)
                        if ($Number(object.totalThreads) !== 0)
                            message.totalThreads = object.totalThreads >>> 0;
                    if (object.done != null)
                        if (object.done)
                            message.done = $Boolean(object.done);
                    if (object.timezone != null)
                        if (typeof object.timezone !== "string" || object.timezone.length)
                            message.timezone = $String(object.timezone);
                    return message;
                };

                SearchProgress.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.arrays || options.defaults)
                        object.results = [];
                    if (options.defaults) {
                        object.total = 0;
                        object.truncated = false;
                        object.partial = false;
                        object.skippedThreads = 0;
                        object.scannedThreads = 0;
                        object.totalThreads = 0;
                        object.done = false;
                        object.timezone = "";
                    }
                    if (message.results && message.results.length) {
                        object.results = $Array(message.results.length);
                        for (var j = 0; j < message.results.length; ++j)
                            object.results[j] = $root.codexweb.v1.SearchMatch.toObject(message.results[j], options, _depth + 1);
                    }
                    if (message.total != null && $Object.hasOwnProperty.call(message, "total"))
                        object.total = message.total;
                    if (message.truncated != null && $Object.hasOwnProperty.call(message, "truncated"))
                        object.truncated = message.truncated;
                    if (message.partial != null && $Object.hasOwnProperty.call(message, "partial"))
                        object.partial = message.partial;
                    if (message.skippedThreads != null && $Object.hasOwnProperty.call(message, "skippedThreads"))
                        object.skippedThreads = message.skippedThreads;
                    if (message.scannedThreads != null && $Object.hasOwnProperty.call(message, "scannedThreads"))
                        object.scannedThreads = message.scannedThreads;
                    if (message.totalThreads != null && $Object.hasOwnProperty.call(message, "totalThreads"))
                        object.totalThreads = message.totalThreads;
                    if (message.done != null && $Object.hasOwnProperty.call(message, "done"))
                        object.done = message.done;
                    if (message.timezone != null && $Object.hasOwnProperty.call(message, "timezone"))
                        object.timezone = message.timezone;
                    return object;
                };

                SearchProgress.prototype.toJSON = function() {
                    return SearchProgress.toObject(this, $protobuf.util.toJSONOptions);
                };

                SearchProgress.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.SearchProgress";
                };

                return SearchProgress;
            })();

            v1.SearchResponse = (function() {

                var SearchResponse = function (properties) {
                    this.results = [];
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                SearchResponse.prototype.results = $util.emptyArray;
                SearchResponse.prototype.total = 0;
                SearchResponse.prototype.truncated = false;
                SearchResponse.prototype.partial = false;
                SearchResponse.prototype.skippedThreads = 0;
                SearchResponse.prototype.timedOut = false;
                SearchResponse.prototype.timezone = "";

                SearchResponse.create = function(properties) {
                    return new SearchResponse(properties);
                };

                SearchResponse.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.results != null && message.results.length)
                        for (var i = 0; i < message.results.length; ++i)
                            $root.codexweb.v1.SearchMatch.encode(message.results[i], writer.uint32(10).fork(), _depth + 1).ldelim();
                    if (message.total != null && $Object.hasOwnProperty.call(message, "total") && message.total !== 0)
                        writer.uint32(16).uint32(message.total);
                    if (message.truncated != null && $Object.hasOwnProperty.call(message, "truncated") && message.truncated !== false)
                        writer.uint32(24).bool(message.truncated);
                    if (message.partial != null && $Object.hasOwnProperty.call(message, "partial") && message.partial !== false)
                        writer.uint32(32).bool(message.partial);
                    if (message.skippedThreads != null && $Object.hasOwnProperty.call(message, "skippedThreads") && message.skippedThreads !== 0)
                        writer.uint32(40).uint32(message.skippedThreads);
                    if (message.timedOut != null && $Object.hasOwnProperty.call(message, "timedOut") && message.timedOut !== false)
                        writer.uint32(48).bool(message.timedOut);
                    if (message.timezone != null && $Object.hasOwnProperty.call(message, "timezone") && message.timezone !== "")
                        writer.uint32(58).string(message.timezone);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                SearchResponse.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                SearchResponse.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.SearchResponse();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if (!(message.results && message.results.length))
                                    message.results = [];
                                message.results.push($root.codexweb.v1.SearchMatch.decode(reader, reader.size(), $undefined, _depth + 1));
                                continue;
                            }
                        case 2: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.uint32())
                                    message.total = value;
                                else
                                    delete message.total;
                                continue;
                            }
                        case 3: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.bool())
                                    message.truncated = value;
                                else
                                    delete message.truncated;
                                continue;
                            }
                        case 4: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.bool())
                                    message.partial = value;
                                else
                                    delete message.partial;
                                continue;
                            }
                        case 5: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.uint32())
                                    message.skippedThreads = value;
                                else
                                    delete message.skippedThreads;
                                continue;
                            }
                        case 6: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.bool())
                                    message.timedOut = value;
                                else
                                    delete message.timedOut;
                                continue;
                            }
                        case 7: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.timezone = value;
                                else
                                    delete message.timezone;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                SearchResponse.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                SearchResponse.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.results != null && $Object.hasOwnProperty.call(message, "results")) {
                        if (!$Array.isArray(message.results))
                            return "results: array expected";
                        for (var i = 0; i < message.results.length; ++i) {
                            var error = $root.codexweb.v1.SearchMatch.verify(message.results[i], _depth + 1);
                            if (error)
                                return "results." + error;
                        }
                    }
                    if (message.total != null && $Object.hasOwnProperty.call(message, "total"))
                        if (!$util.isInteger(message.total))
                            return "total: integer expected";
                    if (message.truncated != null && $Object.hasOwnProperty.call(message, "truncated"))
                        if (typeof message.truncated !== "boolean")
                            return "truncated: boolean expected";
                    if (message.partial != null && $Object.hasOwnProperty.call(message, "partial"))
                        if (typeof message.partial !== "boolean")
                            return "partial: boolean expected";
                    if (message.skippedThreads != null && $Object.hasOwnProperty.call(message, "skippedThreads"))
                        if (!$util.isInteger(message.skippedThreads))
                            return "skippedThreads: integer expected";
                    if (message.timedOut != null && $Object.hasOwnProperty.call(message, "timedOut"))
                        if (typeof message.timedOut !== "boolean")
                            return "timedOut: boolean expected";
                    if (message.timezone != null && $Object.hasOwnProperty.call(message, "timezone"))
                        if (!$util.isString(message.timezone))
                            return "timezone: string expected";
                    return null;
                };

                SearchResponse.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.SearchResponse)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.SearchResponse: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.SearchResponse();
                    if (object.results) {
                        if (!$Array.isArray(object.results))
                            throw $TypeError(".codexweb.v1.SearchResponse.results: array expected");
                        message.results = $Array(object.results.length);
                        for (var i = 0; i < object.results.length; ++i) {
                            if (!$util.isObject(object.results[i]))
                                throw $TypeError(".codexweb.v1.SearchResponse.results: object expected");
                            message.results[i] = $root.codexweb.v1.SearchMatch.fromObject(object.results[i], _depth + 1);
                        }
                    }
                    if (object.total != null)
                        if ($Number(object.total) !== 0)
                            message.total = object.total >>> 0;
                    if (object.truncated != null)
                        if (object.truncated)
                            message.truncated = $Boolean(object.truncated);
                    if (object.partial != null)
                        if (object.partial)
                            message.partial = $Boolean(object.partial);
                    if (object.skippedThreads != null)
                        if ($Number(object.skippedThreads) !== 0)
                            message.skippedThreads = object.skippedThreads >>> 0;
                    if (object.timedOut != null)
                        if (object.timedOut)
                            message.timedOut = $Boolean(object.timedOut);
                    if (object.timezone != null)
                        if (typeof object.timezone !== "string" || object.timezone.length)
                            message.timezone = $String(object.timezone);
                    return message;
                };

                SearchResponse.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.arrays || options.defaults)
                        object.results = [];
                    if (options.defaults) {
                        object.total = 0;
                        object.truncated = false;
                        object.partial = false;
                        object.skippedThreads = 0;
                        object.timedOut = false;
                        object.timezone = "";
                    }
                    if (message.results && message.results.length) {
                        object.results = $Array(message.results.length);
                        for (var j = 0; j < message.results.length; ++j)
                            object.results[j] = $root.codexweb.v1.SearchMatch.toObject(message.results[j], options, _depth + 1);
                    }
                    if (message.total != null && $Object.hasOwnProperty.call(message, "total"))
                        object.total = message.total;
                    if (message.truncated != null && $Object.hasOwnProperty.call(message, "truncated"))
                        object.truncated = message.truncated;
                    if (message.partial != null && $Object.hasOwnProperty.call(message, "partial"))
                        object.partial = message.partial;
                    if (message.skippedThreads != null && $Object.hasOwnProperty.call(message, "skippedThreads"))
                        object.skippedThreads = message.skippedThreads;
                    if (message.timedOut != null && $Object.hasOwnProperty.call(message, "timedOut"))
                        object.timedOut = message.timedOut;
                    if (message.timezone != null && $Object.hasOwnProperty.call(message, "timezone"))
                        object.timezone = message.timezone;
                    return object;
                };

                SearchResponse.prototype.toJSON = function() {
                    return SearchResponse.toObject(this, $protobuf.util.toJSONOptions);
                };

                SearchResponse.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.SearchResponse";
                };

                return SearchResponse;
            })();

            v1.SearchStreamRecord = (function() {

                var SearchStreamRecord = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                SearchStreamRecord.prototype.progress = null;
                SearchStreamRecord.prototype.response = null;
                SearchStreamRecord.prototype.error = null;

                var $oneOfFields;

                $Object.defineProperty(SearchStreamRecord.prototype, "record", {
                    get: $util.oneOfGetter($oneOfFields = ["progress", "response", "error"]),
                    set: $util.oneOfSetter($oneOfFields)
                });

                SearchStreamRecord.create = function(properties) {
                    return new SearchStreamRecord(properties);
                };

                SearchStreamRecord.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.progress != null && $Object.hasOwnProperty.call(message, "progress"))
                        $root.codexweb.v1.SearchProgress.encode(message.progress, writer.uint32(10).fork(), _depth + 1).ldelim();
                    if (message.response != null && $Object.hasOwnProperty.call(message, "response"))
                        $root.codexweb.v1.SearchResponse.encode(message.response, writer.uint32(18).fork(), _depth + 1).ldelim();
                    if (message.error != null && $Object.hasOwnProperty.call(message, "error"))
                        $root.codexweb.v1.ApiError.encode(message.error, writer.uint32(26).fork(), _depth + 1).ldelim();
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                SearchStreamRecord.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                SearchStreamRecord.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.SearchStreamRecord();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                message.progress = $root.codexweb.v1.SearchProgress.decode(reader, reader.size(), $undefined, _depth + 1, message.progress);
                                message.record = "progress";
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                message.response = $root.codexweb.v1.SearchResponse.decode(reader, reader.size(), $undefined, _depth + 1, message.response);
                                message.record = "response";
                                continue;
                            }
                        case 3: {
                                if (wireType !== 2)
                                    break;
                                message.error = $root.codexweb.v1.ApiError.decode(reader, reader.size(), $undefined, _depth + 1, message.error);
                                message.record = "error";
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                SearchStreamRecord.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                SearchStreamRecord.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    var properties = {};
                    if (message.progress != null && $Object.hasOwnProperty.call(message, "progress")) {
                        properties.record = 1;
                        {
                            var error = $root.codexweb.v1.SearchProgress.verify(message.progress, _depth + 1);
                            if (error)
                                return "progress." + error;
                        }
                    }
                    if (message.response != null && $Object.hasOwnProperty.call(message, "response")) {
                        if (properties.record === 1)
                            return "record: multiple values";
                        properties.record = 1;
                        {
                            var error = $root.codexweb.v1.SearchResponse.verify(message.response, _depth + 1);
                            if (error)
                                return "response." + error;
                        }
                    }
                    if (message.error != null && $Object.hasOwnProperty.call(message, "error")) {
                        if (properties.record === 1)
                            return "record: multiple values";
                        properties.record = 1;
                        {
                            var error = $root.codexweb.v1.ApiError.verify(message.error, _depth + 1);
                            if (error)
                                return "error." + error;
                        }
                    }
                    return null;
                };

                SearchStreamRecord.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.SearchStreamRecord)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.SearchStreamRecord: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.SearchStreamRecord();
                    if (object.progress != null) {
                        if (!$util.isObject(object.progress))
                            throw $TypeError(".codexweb.v1.SearchStreamRecord.progress: object expected");
                        message.progress = $root.codexweb.v1.SearchProgress.fromObject(object.progress, _depth + 1);
                    }
                    if (object.response != null) {
                        if (!$util.isObject(object.response))
                            throw $TypeError(".codexweb.v1.SearchStreamRecord.response: object expected");
                        message.response = $root.codexweb.v1.SearchResponse.fromObject(object.response, _depth + 1);
                    }
                    if (object.error != null) {
                        if (!$util.isObject(object.error))
                            throw $TypeError(".codexweb.v1.SearchStreamRecord.error: object expected");
                        message.error = $root.codexweb.v1.ApiError.fromObject(object.error, _depth + 1);
                    }
                    return message;
                };

                SearchStreamRecord.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (message.progress != null && $Object.hasOwnProperty.call(message, "progress")) {
                        object.progress = $root.codexweb.v1.SearchProgress.toObject(message.progress, options, _depth + 1);
                        if (options.oneofs)
                            object.record = "progress";
                    }
                    if (message.response != null && $Object.hasOwnProperty.call(message, "response")) {
                        object.response = $root.codexweb.v1.SearchResponse.toObject(message.response, options, _depth + 1);
                        if (options.oneofs)
                            object.record = "response";
                    }
                    if (message.error != null && $Object.hasOwnProperty.call(message, "error")) {
                        object.error = $root.codexweb.v1.ApiError.toObject(message.error, options, _depth + 1);
                        if (options.oneofs)
                            object.record = "error";
                    }
                    return object;
                };

                SearchStreamRecord.prototype.toJSON = function() {
                    return SearchStreamRecord.toObject(this, $protobuf.util.toJSONOptions);
                };

                SearchStreamRecord.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.SearchStreamRecord";
                };

                return SearchStreamRecord;
            })();

            v1.PinsResponse = (function() {

                var PinsResponse = function (properties) {
                    this.threadIds = [];
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                PinsResponse.prototype.storeId = "";
                PinsResponse.prototype.revision = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                PinsResponse.prototype.threadIds = $util.emptyArray;

                PinsResponse.create = function(properties) {
                    return new PinsResponse(properties);
                };

                PinsResponse.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.storeId != null && $Object.hasOwnProperty.call(message, "storeId") && message.storeId !== "")
                        writer.uint32(10).string(message.storeId);
                    if (message.revision != null && $Object.hasOwnProperty.call(message, "revision") && (typeof message.revision === "object" ? message.revision.low || message.revision.high : message.revision !== 0))
                        writer.uint32(16).int64(message.revision);
                    if (message.threadIds != null && message.threadIds.length)
                        for (var i = 0; i < message.threadIds.length; ++i)
                            writer.uint32(26).string(message.threadIds[i]);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                PinsResponse.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                PinsResponse.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.PinsResponse();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.storeId = value;
                                else
                                    delete message.storeId;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 0)
                                    break;
                                if (typeof (value = reader.int64()) === "object" ? value.low || value.high : value !== 0)
                                    message.revision = value;
                                else
                                    delete message.revision;
                                continue;
                            }
                        case 3: {
                                if (wireType !== 2)
                                    break;
                                if (!(message.threadIds && message.threadIds.length))
                                    message.threadIds = [];
                                message.threadIds.push(reader.stringVerify());
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                PinsResponse.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                PinsResponse.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.storeId != null && $Object.hasOwnProperty.call(message, "storeId"))
                        if (!$util.isString(message.storeId))
                            return "storeId: string expected";
                    if (message.revision != null && $Object.hasOwnProperty.call(message, "revision"))
                        if (!$util.isInteger(message.revision) && !(message.revision && $util.isInteger(message.revision.low) && $util.isInteger(message.revision.high)))
                            return "revision: integer|Long expected";
                    if (message.threadIds != null && $Object.hasOwnProperty.call(message, "threadIds")) {
                        if (!$Array.isArray(message.threadIds))
                            return "threadIds: array expected";
                        for (var i = 0; i < message.threadIds.length; ++i)
                            if (!$util.isString(message.threadIds[i]))
                                return "threadIds: string[] expected";
                    }
                    return null;
                };

                PinsResponse.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.PinsResponse)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.PinsResponse: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.PinsResponse();
                    if (object.storeId != null)
                        if (typeof object.storeId !== "string" || object.storeId.length)
                            message.storeId = $String(object.storeId);
                    if (object.revision != null)
                        if (typeof object.revision === "object" ? object.revision.low || object.revision.high : $Number(object.revision) !== 0)
                            if ($util.Long)
                                message.revision = $util.Long.fromValue(object.revision, false);
                            else if (typeof object.revision === "string")
                                message.revision = $parseInt(object.revision, 10);
                            else if (typeof object.revision === "number")
                                message.revision = object.revision;
                            else if (typeof object.revision === "object")
                                message.revision = new $util.LongBits(object.revision.low >>> 0, object.revision.high >>> 0).toNumber();
                    if (object.threadIds) {
                        if (!$Array.isArray(object.threadIds))
                            throw $TypeError(".codexweb.v1.PinsResponse.threadIds: array expected");
                        message.threadIds = $Array(object.threadIds.length);
                        for (var i = 0; i < object.threadIds.length; ++i)
                            message.threadIds[i] = $String(object.threadIds[i]);
                    }
                    return message;
                };

                PinsResponse.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.arrays || options.defaults)
                        object.threadIds = [];
                    if (options.defaults) {
                        object.storeId = "";
                        if ($util.Long) {
                            var long = new $util.Long(0, 0, false);
                            object.revision = options.longs === $String ? long.toString() : options.longs === $Number ? long.toNumber() : typeof $BigInt !== "undefined" && options.longs === $BigInt ? long.toBigInt() : long;
                        } else
                            object.revision = options.longs === $String ? "0" : typeof $BigInt !== "undefined" && options.longs === $BigInt ? $BigInt("0") : 0;
                    }
                    if (message.storeId != null && $Object.hasOwnProperty.call(message, "storeId"))
                        object.storeId = message.storeId;
                    if (message.revision != null && $Object.hasOwnProperty.call(message, "revision"))
                        if (typeof $BigInt !== "undefined" && options.longs === $BigInt)
                            object.revision = typeof message.revision === "number" ? $BigInt(message.revision) : $util.Long.fromBits(message.revision.low >>> 0, message.revision.high >>> 0, false).toBigInt();
                        else if (typeof message.revision === "number")
                            object.revision = options.longs === $String ? $String(message.revision) : message.revision;
                        else
                            object.revision = options.longs === $String ? $util.Long.prototype.toString.call(message.revision) : options.longs === $Number ? new $util.LongBits(message.revision.low >>> 0, message.revision.high >>> 0).toNumber() : message.revision;
                    if (message.threadIds && message.threadIds.length) {
                        object.threadIds = $Array(message.threadIds.length);
                        for (var j = 0; j < message.threadIds.length; ++j)
                            object.threadIds[j] = message.threadIds[j];
                    }
                    return object;
                };

                PinsResponse.prototype.toJSON = function() {
                    return PinsResponse.toObject(this, $protobuf.util.toJSONOptions);
                };

                PinsResponse.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.PinsResponse";
                };

                return PinsResponse;
            })();

            v1.PinUpdateRequest = (function() {

                var PinUpdateRequest = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                PinUpdateRequest.prototype.threadId = "";
                PinUpdateRequest.prototype.pinned = null;

                var $oneOfFields;

                // Virtual OneOf for proto3 optional field
                $Object.defineProperty(PinUpdateRequest.prototype, "_pinned", {
                    get: $util.oneOfGetter($oneOfFields = ["pinned"]),
                    set: $util.oneOfSetter($oneOfFields)
                });

                PinUpdateRequest.create = function(properties) {
                    return new PinUpdateRequest(properties);
                };

                PinUpdateRequest.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId") && message.threadId !== "")
                        writer.uint32(10).string(message.threadId);
                    if (message.pinned != null && $Object.hasOwnProperty.call(message, "pinned"))
                        writer.uint32(16).bool(message.pinned);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                PinUpdateRequest.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                PinUpdateRequest.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.PinUpdateRequest();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.threadId = value;
                                else
                                    delete message.threadId;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 0)
                                    break;
                                message.pinned = reader.bool();
                                message._pinned = "pinned";
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                PinUpdateRequest.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                PinUpdateRequest.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    var properties = {};
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId"))
                        if (!$util.isString(message.threadId))
                            return "threadId: string expected";
                    if (message.pinned != null && $Object.hasOwnProperty.call(message, "pinned")) {
                        properties._pinned = 1;
                        if (typeof message.pinned !== "boolean")
                            return "pinned: boolean expected";
                    }
                    return null;
                };

                PinUpdateRequest.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.PinUpdateRequest)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.PinUpdateRequest: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.PinUpdateRequest();
                    if (object.threadId != null)
                        if (typeof object.threadId !== "string" || object.threadId.length)
                            message.threadId = $String(object.threadId);
                    if (object.pinned != null)
                        message.pinned = $Boolean(object.pinned);
                    return message;
                };

                PinUpdateRequest.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults)
                        object.threadId = "";
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId"))
                        object.threadId = message.threadId;
                    if (message.pinned != null && $Object.hasOwnProperty.call(message, "pinned"))
                        object.pinned = message.pinned;
                    return object;
                };

                PinUpdateRequest.prototype.toJSON = function() {
                    return PinUpdateRequest.toObject(this, $protobuf.util.toJSONOptions);
                };

                PinUpdateRequest.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.PinUpdateRequest";
                };

                return PinUpdateRequest;
            })();

            v1.PinMigrationRequest = (function() {

                var PinMigrationRequest = function (properties) {
                    this.threadIds = [];
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                PinMigrationRequest.prototype.threadIds = $util.emptyArray;

                PinMigrationRequest.create = function(properties) {
                    return new PinMigrationRequest(properties);
                };

                PinMigrationRequest.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.threadIds != null && message.threadIds.length)
                        for (var i = 0; i < message.threadIds.length; ++i)
                            writer.uint32(10).string(message.threadIds[i]);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                PinMigrationRequest.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                PinMigrationRequest.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.PinMigrationRequest();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if (!(message.threadIds && message.threadIds.length))
                                    message.threadIds = [];
                                message.threadIds.push(reader.stringVerify());
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                PinMigrationRequest.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                PinMigrationRequest.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.threadIds != null && $Object.hasOwnProperty.call(message, "threadIds")) {
                        if (!$Array.isArray(message.threadIds))
                            return "threadIds: array expected";
                        for (var i = 0; i < message.threadIds.length; ++i)
                            if (!$util.isString(message.threadIds[i]))
                                return "threadIds: string[] expected";
                    }
                    return null;
                };

                PinMigrationRequest.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.PinMigrationRequest)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.PinMigrationRequest: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.PinMigrationRequest();
                    if (object.threadIds) {
                        if (!$Array.isArray(object.threadIds))
                            throw $TypeError(".codexweb.v1.PinMigrationRequest.threadIds: array expected");
                        message.threadIds = $Array(object.threadIds.length);
                        for (var i = 0; i < object.threadIds.length; ++i)
                            message.threadIds[i] = $String(object.threadIds[i]);
                    }
                    return message;
                };

                PinMigrationRequest.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.arrays || options.defaults)
                        object.threadIds = [];
                    if (message.threadIds && message.threadIds.length) {
                        object.threadIds = $Array(message.threadIds.length);
                        for (var j = 0; j < message.threadIds.length; ++j)
                            object.threadIds[j] = message.threadIds[j];
                    }
                    return object;
                };

                PinMigrationRequest.prototype.toJSON = function() {
                    return PinMigrationRequest.toObject(this, $protobuf.util.toJSONOptions);
                };

                PinMigrationRequest.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.PinMigrationRequest";
                };

                return PinMigrationRequest;
            })();

            v1.SoundPreference = (function() {

                var SoundPreference = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                SoundPreference.prototype.enabled = null;

                var $oneOfFields;

                // Virtual OneOf for proto3 optional field
                $Object.defineProperty(SoundPreference.prototype, "_enabled", {
                    get: $util.oneOfGetter($oneOfFields = ["enabled"]),
                    set: $util.oneOfSetter($oneOfFields)
                });

                SoundPreference.create = function(properties) {
                    return new SoundPreference(properties);
                };

                SoundPreference.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.enabled != null && $Object.hasOwnProperty.call(message, "enabled"))
                        writer.uint32(8).bool(message.enabled);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                SoundPreference.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                SoundPreference.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.SoundPreference();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 0)
                                    break;
                                message.enabled = reader.bool();
                                message._enabled = "enabled";
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                SoundPreference.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                SoundPreference.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    var properties = {};
                    if (message.enabled != null && $Object.hasOwnProperty.call(message, "enabled")) {
                        properties._enabled = 1;
                        if (typeof message.enabled !== "boolean")
                            return "enabled: boolean expected";
                    }
                    return null;
                };

                SoundPreference.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.SoundPreference)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.SoundPreference: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.SoundPreference();
                    if (object.enabled != null)
                        message.enabled = $Boolean(object.enabled);
                    return message;
                };

                SoundPreference.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (message.enabled != null && $Object.hasOwnProperty.call(message, "enabled"))
                        object.enabled = message.enabled;
                    return object;
                };

                SoundPreference.prototype.toJSON = function() {
                    return SoundPreference.toObject(this, $protobuf.util.toJSONOptions);
                };

                SoundPreference.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.SoundPreference";
                };

                return SoundPreference;
            })();

            v1.SoundVolumeRequest = (function() {

                var SoundVolumeRequest = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                SoundVolumeRequest.prototype.kind = "";
                SoundVolumeRequest.prototype.volume = null;

                var $oneOfFields;

                // Virtual OneOf for proto3 optional field
                $Object.defineProperty(SoundVolumeRequest.prototype, "_volume", {
                    get: $util.oneOfGetter($oneOfFields = ["volume"]),
                    set: $util.oneOfSetter($oneOfFields)
                });

                SoundVolumeRequest.create = function(properties) {
                    return new SoundVolumeRequest(properties);
                };

                SoundVolumeRequest.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.kind != null && $Object.hasOwnProperty.call(message, "kind") && message.kind !== "")
                        writer.uint32(10).string(message.kind);
                    if (message.volume != null && $Object.hasOwnProperty.call(message, "volume"))
                        writer.uint32(16).uint32(message.volume);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                SoundVolumeRequest.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                SoundVolumeRequest.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.SoundVolumeRequest();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.kind = value;
                                else
                                    delete message.kind;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 0)
                                    break;
                                message.volume = reader.uint32();
                                message._volume = "volume";
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                SoundVolumeRequest.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                SoundVolumeRequest.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    var properties = {};
                    if (message.kind != null && $Object.hasOwnProperty.call(message, "kind"))
                        if (!$util.isString(message.kind))
                            return "kind: string expected";
                    if (message.volume != null && $Object.hasOwnProperty.call(message, "volume")) {
                        properties._volume = 1;
                        if (!$util.isInteger(message.volume))
                            return "volume: integer expected";
                    }
                    return null;
                };

                SoundVolumeRequest.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.SoundVolumeRequest)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.SoundVolumeRequest: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.SoundVolumeRequest();
                    if (object.kind != null)
                        if (typeof object.kind !== "string" || object.kind.length)
                            message.kind = $String(object.kind);
                    if (object.volume != null)
                        message.volume = object.volume >>> 0;
                    return message;
                };

                SoundVolumeRequest.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults)
                        object.kind = "";
                    if (message.kind != null && $Object.hasOwnProperty.call(message, "kind"))
                        object.kind = message.kind;
                    if (message.volume != null && $Object.hasOwnProperty.call(message, "volume"))
                        object.volume = message.volume;
                    return object;
                };

                SoundVolumeRequest.prototype.toJSON = function() {
                    return SoundVolumeRequest.toObject(this, $protobuf.util.toJSONOptions);
                };

                SoundVolumeRequest.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.SoundVolumeRequest";
                };

                return SoundVolumeRequest;
            })();

            v1.SoundVolumes = (function() {

                var SoundVolumes = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                SoundVolumes.prototype.completed = 0;
                SoundVolumes.prototype.question = 0;

                SoundVolumes.create = function(properties) {
                    return new SoundVolumes(properties);
                };

                SoundVolumes.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.completed != null && $Object.hasOwnProperty.call(message, "completed") && message.completed !== 0)
                        writer.uint32(8).uint32(message.completed);
                    if (message.question != null && $Object.hasOwnProperty.call(message, "question") && message.question !== 0)
                        writer.uint32(16).uint32(message.question);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                SoundVolumes.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                SoundVolumes.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.SoundVolumes();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.uint32())
                                    message.completed = value;
                                else
                                    delete message.completed;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.uint32())
                                    message.question = value;
                                else
                                    delete message.question;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                SoundVolumes.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                SoundVolumes.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.completed != null && $Object.hasOwnProperty.call(message, "completed"))
                        if (!$util.isInteger(message.completed))
                            return "completed: integer expected";
                    if (message.question != null && $Object.hasOwnProperty.call(message, "question"))
                        if (!$util.isInteger(message.question))
                            return "question: integer expected";
                    return null;
                };

                SoundVolumes.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.SoundVolumes)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.SoundVolumes: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.SoundVolumes();
                    if (object.completed != null)
                        if ($Number(object.completed) !== 0)
                            message.completed = object.completed >>> 0;
                    if (object.question != null)
                        if ($Number(object.question) !== 0)
                            message.question = object.question >>> 0;
                    return message;
                };

                SoundVolumes.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults) {
                        object.completed = 0;
                        object.question = 0;
                    }
                    if (message.completed != null && $Object.hasOwnProperty.call(message, "completed"))
                        object.completed = message.completed;
                    if (message.question != null && $Object.hasOwnProperty.call(message, "question"))
                        object.question = message.question;
                    return object;
                };

                SoundVolumes.prototype.toJSON = function() {
                    return SoundVolumes.toObject(this, $protobuf.util.toJSONOptions);
                };

                SoundVolumes.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.SoundVolumes";
                };

                return SoundVolumes;
            })();

            v1.ThemePreference = (function() {

                var ThemePreference = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                ThemePreference.prototype.unset = null;
                ThemePreference.prototype.themeId = null;

                var $oneOfFields;

                $Object.defineProperty(ThemePreference.prototype, "theme", {
                    get: $util.oneOfGetter($oneOfFields = ["unset", "themeId"]),
                    set: $util.oneOfSetter($oneOfFields)
                });

                ThemePreference.create = function(properties) {
                    return new ThemePreference(properties);
                };

                ThemePreference.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.unset != null && $Object.hasOwnProperty.call(message, "unset"))
                        $root.codexweb.v1.Empty.encode(message.unset, writer.uint32(10).fork(), _depth + 1).ldelim();
                    if (message.themeId != null && $Object.hasOwnProperty.call(message, "themeId"))
                        writer.uint32(18).string(message.themeId);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                ThemePreference.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                ThemePreference.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.ThemePreference();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                message.unset = $root.codexweb.v1.Empty.decode(reader, reader.size(), $undefined, _depth + 1, message.unset);
                                message.theme = "unset";
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                message.themeId = reader.stringVerify();
                                message.theme = "themeId";
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                ThemePreference.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                ThemePreference.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    var properties = {};
                    if (message.unset != null && $Object.hasOwnProperty.call(message, "unset")) {
                        properties.theme = 1;
                        {
                            var error = $root.codexweb.v1.Empty.verify(message.unset, _depth + 1);
                            if (error)
                                return "unset." + error;
                        }
                    }
                    if (message.themeId != null && $Object.hasOwnProperty.call(message, "themeId")) {
                        if (properties.theme === 1)
                            return "theme: multiple values";
                        properties.theme = 1;
                        if (!$util.isString(message.themeId))
                            return "themeId: string expected";
                    }
                    return null;
                };

                ThemePreference.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.ThemePreference)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.ThemePreference: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.ThemePreference();
                    if (object.unset != null) {
                        if (!$util.isObject(object.unset))
                            throw $TypeError(".codexweb.v1.ThemePreference.unset: object expected");
                        message.unset = $root.codexweb.v1.Empty.fromObject(object.unset, _depth + 1);
                    }
                    if (object.themeId != null)
                        message.themeId = $String(object.themeId);
                    return message;
                };

                ThemePreference.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (message.unset != null && $Object.hasOwnProperty.call(message, "unset")) {
                        object.unset = $root.codexweb.v1.Empty.toObject(message.unset, options, _depth + 1);
                        if (options.oneofs)
                            object.theme = "unset";
                    }
                    if (message.themeId != null && $Object.hasOwnProperty.call(message, "themeId")) {
                        object.themeId = message.themeId;
                        if (options.oneofs)
                            object.theme = "themeId";
                    }
                    return object;
                };

                ThemePreference.prototype.toJSON = function() {
                    return ThemePreference.toObject(this, $protobuf.util.toJSONOptions);
                };

                ThemePreference.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.ThemePreference";
                };

                return ThemePreference;
            })();

            v1.ThemeInfo = (function() {

                var ThemeInfo = function (properties) {
                    this.colors = {};
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                ThemeInfo.prototype.id = "";
                ThemeInfo.prototype.name = "";
                ThemeInfo.prototype.mode = "";
                ThemeInfo.prototype.colors = $util.emptyObject;

                ThemeInfo.create = function(properties) {
                    return new ThemeInfo(properties);
                };

                ThemeInfo.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.id != null && $Object.hasOwnProperty.call(message, "id") && message.id !== "")
                        writer.uint32(10).string(message.id);
                    if (message.name != null && $Object.hasOwnProperty.call(message, "name") && message.name !== "")
                        writer.uint32(18).string(message.name);
                    if (message.mode != null && $Object.hasOwnProperty.call(message, "mode") && message.mode !== "")
                        writer.uint32(26).string(message.mode);
                    if (message.colors != null && $Object.hasOwnProperty.call(message, "colors"))
                        for (var keys = $Object.keys(message.colors), i = 0; i < keys.length; ++i)
                            writer.uint32(34).fork().uint32(10).string(keys[i]).uint32(18).string(message.colors[keys[i]]).ldelim();
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                ThemeInfo.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                ThemeInfo.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, key, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.ThemeInfo();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.id = value;
                                else
                                    delete message.id;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.name = value;
                                else
                                    delete message.name;
                                continue;
                            }
                        case 3: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.mode = value;
                                else
                                    delete message.mode;
                                continue;
                            }
                        case 4: {
                                if (wireType !== 2)
                                    break;
                                if (message.colors === $util.emptyObject)
                                    message.colors = {};
                                var end2 = reader.size() + reader.pos;
                                if (end2 > reader.len)
                                    throw $RangeError("index out of range");
                                reader.len = end2;
                                key = "";
                                value = "";
                                while (reader.pos < end2) {
                                    var tag2 = reader.tag();
                                    wireType = tag2 & 7;
                                    switch (tag2 >>>= 3) {
                                    case 1:
                                        if (wireType !== 2)
                                            break;
                                        key = reader.stringVerify();
                                        continue;
                                    case 2:
                                        if (wireType !== 2)
                                            break;
                                        value = reader.stringVerify();
                                        continue;
                                    }
                                    reader.skipType(wireType, _depth, tag2);
                                }
                                if (reader.pos !== end2)
                                    throw $RangeError("index out of range");
                                reader.len = end;
                                if (key === "__proto__")
                                    $util.makeProp(message.colors, key);
                                message.colors[key] = value;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                ThemeInfo.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                ThemeInfo.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.id != null && $Object.hasOwnProperty.call(message, "id"))
                        if (!$util.isString(message.id))
                            return "id: string expected";
                    if (message.name != null && $Object.hasOwnProperty.call(message, "name"))
                        if (!$util.isString(message.name))
                            return "name: string expected";
                    if (message.mode != null && $Object.hasOwnProperty.call(message, "mode"))
                        if (!$util.isString(message.mode))
                            return "mode: string expected";
                    if (message.colors != null && $Object.hasOwnProperty.call(message, "colors")) {
                        if (!$util.isObject(message.colors))
                            return "colors: object expected";
                        var key = $Object.keys(message.colors);
                        for (var i = 0; i < key.length; ++i)
                            if (!$util.isString(message.colors[key[i]]))
                                return "colors: string{k:string} expected";
                    }
                    return null;
                };

                ThemeInfo.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.ThemeInfo)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.ThemeInfo: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.ThemeInfo();
                    if (object.id != null)
                        if (typeof object.id !== "string" || object.id.length)
                            message.id = $String(object.id);
                    if (object.name != null)
                        if (typeof object.name !== "string" || object.name.length)
                            message.name = $String(object.name);
                    if (object.mode != null)
                        if (typeof object.mode !== "string" || object.mode.length)
                            message.mode = $String(object.mode);
                    if (object.colors) {
                        if (!$util.isObject(object.colors))
                            throw $TypeError(".codexweb.v1.ThemeInfo.colors: object expected");
                        message.colors = {};
                        for (var keys = $Object.keys(object.colors), i = 0; i < keys.length; ++i) {
                            if (keys[i] === "__proto__")
                                $util.makeProp(message.colors, keys[i]);
                            message.colors[keys[i]] = $String(object.colors[keys[i]]);
                        }
                    }
                    return message;
                };

                ThemeInfo.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.objects || options.defaults)
                        object.colors = {};
                    if (options.defaults) {
                        object.id = "";
                        object.name = "";
                        object.mode = "";
                    }
                    if (message.id != null && $Object.hasOwnProperty.call(message, "id"))
                        object.id = message.id;
                    if (message.name != null && $Object.hasOwnProperty.call(message, "name"))
                        object.name = message.name;
                    if (message.mode != null && $Object.hasOwnProperty.call(message, "mode"))
                        object.mode = message.mode;
                    var keys2;
                    if (message.colors && (keys2 = $Object.keys(message.colors)).length) {
                        object.colors = {};
                        for (var j = 0; j < keys2.length; ++j) {
                            if (keys2[j] === "__proto__")
                                $util.makeProp(object.colors, keys2[j]);
                            object.colors[keys2[j]] = message.colors[keys2[j]];
                        }
                    }
                    return object;
                };

                ThemeInfo.prototype.toJSON = function() {
                    return ThemeInfo.toObject(this, $protobuf.util.toJSONOptions);
                };

                ThemeInfo.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.ThemeInfo";
                };

                return ThemeInfo;
            })();

            v1.ThemesResponse = (function() {

                var ThemesResponse = function (properties) {
                    this.themes = [];
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                ThemesResponse.prototype.themes = $util.emptyArray;
                ThemesResponse.prototype.invalidCount = 0;
                ThemesResponse.prototype.fallback = "";

                ThemesResponse.create = function(properties) {
                    return new ThemesResponse(properties);
                };

                ThemesResponse.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.themes != null && message.themes.length)
                        for (var i = 0; i < message.themes.length; ++i)
                            $root.codexweb.v1.ThemeInfo.encode(message.themes[i], writer.uint32(10).fork(), _depth + 1).ldelim();
                    if (message.invalidCount != null && $Object.hasOwnProperty.call(message, "invalidCount") && message.invalidCount !== 0)
                        writer.uint32(16).uint32(message.invalidCount);
                    if (message.fallback != null && $Object.hasOwnProperty.call(message, "fallback") && message.fallback !== "")
                        writer.uint32(26).string(message.fallback);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                ThemesResponse.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                ThemesResponse.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.ThemesResponse();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if (!(message.themes && message.themes.length))
                                    message.themes = [];
                                message.themes.push($root.codexweb.v1.ThemeInfo.decode(reader, reader.size(), $undefined, _depth + 1));
                                continue;
                            }
                        case 2: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.uint32())
                                    message.invalidCount = value;
                                else
                                    delete message.invalidCount;
                                continue;
                            }
                        case 3: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.fallback = value;
                                else
                                    delete message.fallback;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                ThemesResponse.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                ThemesResponse.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.themes != null && $Object.hasOwnProperty.call(message, "themes")) {
                        if (!$Array.isArray(message.themes))
                            return "themes: array expected";
                        for (var i = 0; i < message.themes.length; ++i) {
                            var error = $root.codexweb.v1.ThemeInfo.verify(message.themes[i], _depth + 1);
                            if (error)
                                return "themes." + error;
                        }
                    }
                    if (message.invalidCount != null && $Object.hasOwnProperty.call(message, "invalidCount"))
                        if (!$util.isInteger(message.invalidCount))
                            return "invalidCount: integer expected";
                    if (message.fallback != null && $Object.hasOwnProperty.call(message, "fallback"))
                        if (!$util.isString(message.fallback))
                            return "fallback: string expected";
                    return null;
                };

                ThemesResponse.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.ThemesResponse)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.ThemesResponse: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.ThemesResponse();
                    if (object.themes) {
                        if (!$Array.isArray(object.themes))
                            throw $TypeError(".codexweb.v1.ThemesResponse.themes: array expected");
                        message.themes = $Array(object.themes.length);
                        for (var i = 0; i < object.themes.length; ++i) {
                            if (!$util.isObject(object.themes[i]))
                                throw $TypeError(".codexweb.v1.ThemesResponse.themes: object expected");
                            message.themes[i] = $root.codexweb.v1.ThemeInfo.fromObject(object.themes[i], _depth + 1);
                        }
                    }
                    if (object.invalidCount != null)
                        if ($Number(object.invalidCount) !== 0)
                            message.invalidCount = object.invalidCount >>> 0;
                    if (object.fallback != null)
                        if (typeof object.fallback !== "string" || object.fallback.length)
                            message.fallback = $String(object.fallback);
                    return message;
                };

                ThemesResponse.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.arrays || options.defaults)
                        object.themes = [];
                    if (options.defaults) {
                        object.invalidCount = 0;
                        object.fallback = "";
                    }
                    if (message.themes && message.themes.length) {
                        object.themes = $Array(message.themes.length);
                        for (var j = 0; j < message.themes.length; ++j)
                            object.themes[j] = $root.codexweb.v1.ThemeInfo.toObject(message.themes[j], options, _depth + 1);
                    }
                    if (message.invalidCount != null && $Object.hasOwnProperty.call(message, "invalidCount"))
                        object.invalidCount = message.invalidCount;
                    if (message.fallback != null && $Object.hasOwnProperty.call(message, "fallback"))
                        object.fallback = message.fallback;
                    return object;
                };

                ThemesResponse.prototype.toJSON = function() {
                    return ThemesResponse.toObject(this, $protobuf.util.toJSONOptions);
                };

                ThemesResponse.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.ThemesResponse";
                };

                return ThemesResponse;
            })();

            v1.PublicConfig = (function() {

                var PublicConfig = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                PublicConfig.prototype.defaultCwd = "";
                PublicConfig.prototype.workspaceRoot = "";
                PublicConfig.prototype.chatDefaults = null;
                PublicConfig.prototype.showToolActivity = false;
                PublicConfig.prototype.historyChunkBytes = $util.Long ? $util.Long.fromBits(0,0,true) : 0;
                PublicConfig.prototype.threadListHttp = false;
                PublicConfig.prototype.uploads = null;
                PublicConfig.prototype.version = "";

                PublicConfig.create = function(properties) {
                    return new PublicConfig(properties);
                };

                PublicConfig.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.defaultCwd != null && $Object.hasOwnProperty.call(message, "defaultCwd") && message.defaultCwd !== "")
                        writer.uint32(10).string(message.defaultCwd);
                    if (message.workspaceRoot != null && $Object.hasOwnProperty.call(message, "workspaceRoot") && message.workspaceRoot !== "")
                        writer.uint32(18).string(message.workspaceRoot);
                    if (message.chatDefaults != null && $Object.hasOwnProperty.call(message, "chatDefaults"))
                        $root.codexweb.v1.JsonValue.encode(message.chatDefaults, writer.uint32(26).fork(), _depth + 1).ldelim();
                    if (message.showToolActivity != null && $Object.hasOwnProperty.call(message, "showToolActivity") && message.showToolActivity !== false)
                        writer.uint32(32).bool(message.showToolActivity);
                    if (message.historyChunkBytes != null && $Object.hasOwnProperty.call(message, "historyChunkBytes") && (typeof message.historyChunkBytes === "object" ? message.historyChunkBytes.low || message.historyChunkBytes.high : message.historyChunkBytes !== 0))
                        writer.uint32(40).uint64(message.historyChunkBytes);
                    if (message.threadListHttp != null && $Object.hasOwnProperty.call(message, "threadListHttp") && message.threadListHttp !== false)
                        writer.uint32(48).bool(message.threadListHttp);
                    if (message.uploads != null && $Object.hasOwnProperty.call(message, "uploads"))
                        $root.codexweb.v1.UploadLimits.encode(message.uploads, writer.uint32(58).fork(), _depth + 1).ldelim();
                    if (message.version != null && $Object.hasOwnProperty.call(message, "version") && message.version !== "")
                        writer.uint32(66).string(message.version);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                PublicConfig.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                PublicConfig.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.PublicConfig();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.defaultCwd = value;
                                else
                                    delete message.defaultCwd;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.workspaceRoot = value;
                                else
                                    delete message.workspaceRoot;
                                continue;
                            }
                        case 3: {
                                if (wireType !== 2)
                                    break;
                                message.chatDefaults = $root.codexweb.v1.JsonValue.decode(reader, reader.size(), $undefined, _depth + 1, message.chatDefaults);
                                continue;
                            }
                        case 4: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.bool())
                                    message.showToolActivity = value;
                                else
                                    delete message.showToolActivity;
                                continue;
                            }
                        case 5: {
                                if (wireType !== 0)
                                    break;
                                if (typeof (value = reader.uint64()) === "object" ? value.low || value.high : value !== 0)
                                    message.historyChunkBytes = value;
                                else
                                    delete message.historyChunkBytes;
                                continue;
                            }
                        case 6: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.bool())
                                    message.threadListHttp = value;
                                else
                                    delete message.threadListHttp;
                                continue;
                            }
                        case 7: {
                                if (wireType !== 2)
                                    break;
                                message.uploads = $root.codexweb.v1.UploadLimits.decode(reader, reader.size(), $undefined, _depth + 1, message.uploads);
                                continue;
                            }
                        case 8: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.version = value;
                                else
                                    delete message.version;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                PublicConfig.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                PublicConfig.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.defaultCwd != null && $Object.hasOwnProperty.call(message, "defaultCwd"))
                        if (!$util.isString(message.defaultCwd))
                            return "defaultCwd: string expected";
                    if (message.workspaceRoot != null && $Object.hasOwnProperty.call(message, "workspaceRoot"))
                        if (!$util.isString(message.workspaceRoot))
                            return "workspaceRoot: string expected";
                    if (message.chatDefaults != null && $Object.hasOwnProperty.call(message, "chatDefaults")) {
                        var error = $root.codexweb.v1.JsonValue.verify(message.chatDefaults, _depth + 1);
                        if (error)
                            return "chatDefaults." + error;
                    }
                    if (message.showToolActivity != null && $Object.hasOwnProperty.call(message, "showToolActivity"))
                        if (typeof message.showToolActivity !== "boolean")
                            return "showToolActivity: boolean expected";
                    if (message.historyChunkBytes != null && $Object.hasOwnProperty.call(message, "historyChunkBytes"))
                        if (!$util.isInteger(message.historyChunkBytes) && !(message.historyChunkBytes && $util.isInteger(message.historyChunkBytes.low) && $util.isInteger(message.historyChunkBytes.high)))
                            return "historyChunkBytes: integer|Long expected";
                    if (message.threadListHttp != null && $Object.hasOwnProperty.call(message, "threadListHttp"))
                        if (typeof message.threadListHttp !== "boolean")
                            return "threadListHttp: boolean expected";
                    if (message.uploads != null && $Object.hasOwnProperty.call(message, "uploads")) {
                        var error = $root.codexweb.v1.UploadLimits.verify(message.uploads, _depth + 1);
                        if (error)
                            return "uploads." + error;
                    }
                    if (message.version != null && $Object.hasOwnProperty.call(message, "version"))
                        if (!$util.isString(message.version))
                            return "version: string expected";
                    return null;
                };

                PublicConfig.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.PublicConfig)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.PublicConfig: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.PublicConfig();
                    if (object.defaultCwd != null)
                        if (typeof object.defaultCwd !== "string" || object.defaultCwd.length)
                            message.defaultCwd = $String(object.defaultCwd);
                    if (object.workspaceRoot != null)
                        if (typeof object.workspaceRoot !== "string" || object.workspaceRoot.length)
                            message.workspaceRoot = $String(object.workspaceRoot);
                    if (object.chatDefaults != null) {
                        if (!$util.isObject(object.chatDefaults))
                            throw $TypeError(".codexweb.v1.PublicConfig.chatDefaults: object expected");
                        message.chatDefaults = $root.codexweb.v1.JsonValue.fromObject(object.chatDefaults, _depth + 1);
                    }
                    if (object.showToolActivity != null)
                        if (object.showToolActivity)
                            message.showToolActivity = $Boolean(object.showToolActivity);
                    if (object.historyChunkBytes != null)
                        if (typeof object.historyChunkBytes === "object" ? object.historyChunkBytes.low || object.historyChunkBytes.high : $Number(object.historyChunkBytes) !== 0)
                            if ($util.Long)
                                message.historyChunkBytes = $util.Long.fromValue(object.historyChunkBytes, true);
                            else if (typeof object.historyChunkBytes === "string")
                                message.historyChunkBytes = $parseInt(object.historyChunkBytes, 10);
                            else if (typeof object.historyChunkBytes === "number")
                                message.historyChunkBytes = object.historyChunkBytes;
                            else if (typeof object.historyChunkBytes === "object")
                                message.historyChunkBytes = new $util.LongBits(object.historyChunkBytes.low >>> 0, object.historyChunkBytes.high >>> 0).toNumber(true);
                    if (object.threadListHttp != null)
                        if (object.threadListHttp)
                            message.threadListHttp = $Boolean(object.threadListHttp);
                    if (object.uploads != null) {
                        if (!$util.isObject(object.uploads))
                            throw $TypeError(".codexweb.v1.PublicConfig.uploads: object expected");
                        message.uploads = $root.codexweb.v1.UploadLimits.fromObject(object.uploads, _depth + 1);
                    }
                    if (object.version != null)
                        if (typeof object.version !== "string" || object.version.length)
                            message.version = $String(object.version);
                    return message;
                };

                PublicConfig.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults) {
                        object.defaultCwd = "";
                        object.workspaceRoot = "";
                        object.chatDefaults = null;
                        object.showToolActivity = false;
                        if ($util.Long) {
                            var long = new $util.Long(0, 0, true);
                            object.historyChunkBytes = options.longs === $String ? long.toString() : options.longs === $Number ? long.toNumber() : typeof $BigInt !== "undefined" && options.longs === $BigInt ? long.toBigInt() : long;
                        } else
                            object.historyChunkBytes = options.longs === $String ? "0" : typeof $BigInt !== "undefined" && options.longs === $BigInt ? $BigInt("0") : 0;
                        object.threadListHttp = false;
                        object.uploads = null;
                        object.version = "";
                    }
                    if (message.defaultCwd != null && $Object.hasOwnProperty.call(message, "defaultCwd"))
                        object.defaultCwd = message.defaultCwd;
                    if (message.workspaceRoot != null && $Object.hasOwnProperty.call(message, "workspaceRoot"))
                        object.workspaceRoot = message.workspaceRoot;
                    if (message.chatDefaults != null && $Object.hasOwnProperty.call(message, "chatDefaults"))
                        object.chatDefaults = $root.codexweb.v1.JsonValue.toObject(message.chatDefaults, options, _depth + 1);
                    if (message.showToolActivity != null && $Object.hasOwnProperty.call(message, "showToolActivity"))
                        object.showToolActivity = message.showToolActivity;
                    if (message.historyChunkBytes != null && $Object.hasOwnProperty.call(message, "historyChunkBytes"))
                        if (typeof $BigInt !== "undefined" && options.longs === $BigInt)
                            object.historyChunkBytes = typeof message.historyChunkBytes === "number" ? $BigInt(message.historyChunkBytes) : $util.Long.fromBits(message.historyChunkBytes.low >>> 0, message.historyChunkBytes.high >>> 0, true).toBigInt();
                        else if (typeof message.historyChunkBytes === "number")
                            object.historyChunkBytes = options.longs === $String ? $String(message.historyChunkBytes) : message.historyChunkBytes;
                        else
                            object.historyChunkBytes = options.longs === $String ? $util.Long.prototype.toString.call(message.historyChunkBytes) : options.longs === $Number ? new $util.LongBits(message.historyChunkBytes.low >>> 0, message.historyChunkBytes.high >>> 0).toNumber(true) : message.historyChunkBytes;
                    if (message.threadListHttp != null && $Object.hasOwnProperty.call(message, "threadListHttp"))
                        object.threadListHttp = message.threadListHttp;
                    if (message.uploads != null && $Object.hasOwnProperty.call(message, "uploads"))
                        object.uploads = $root.codexweb.v1.UploadLimits.toObject(message.uploads, options, _depth + 1);
                    if (message.version != null && $Object.hasOwnProperty.call(message, "version"))
                        object.version = message.version;
                    return object;
                };

                PublicConfig.prototype.toJSON = function() {
                    return PublicConfig.toObject(this, $protobuf.util.toJSONOptions);
                };

                PublicConfig.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.PublicConfig";
                };

                return PublicConfig;
            })();

            v1.UploadLimits = (function() {

                var UploadLimits = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                UploadLimits.prototype.maxBytes = $util.Long ? $util.Long.fromBits(0,0,true) : 0;
                UploadLimits.prototype.maxFiles = 0;
                UploadLimits.prototype.maxTotalBytes = $util.Long ? $util.Long.fromBits(0,0,true) : 0;

                UploadLimits.create = function(properties) {
                    return new UploadLimits(properties);
                };

                UploadLimits.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.maxBytes != null && $Object.hasOwnProperty.call(message, "maxBytes") && (typeof message.maxBytes === "object" ? message.maxBytes.low || message.maxBytes.high : message.maxBytes !== 0))
                        writer.uint32(8).uint64(message.maxBytes);
                    if (message.maxFiles != null && $Object.hasOwnProperty.call(message, "maxFiles") && message.maxFiles !== 0)
                        writer.uint32(16).uint32(message.maxFiles);
                    if (message.maxTotalBytes != null && $Object.hasOwnProperty.call(message, "maxTotalBytes") && (typeof message.maxTotalBytes === "object" ? message.maxTotalBytes.low || message.maxTotalBytes.high : message.maxTotalBytes !== 0))
                        writer.uint32(24).uint64(message.maxTotalBytes);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                UploadLimits.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                UploadLimits.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.UploadLimits();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 0)
                                    break;
                                if (typeof (value = reader.uint64()) === "object" ? value.low || value.high : value !== 0)
                                    message.maxBytes = value;
                                else
                                    delete message.maxBytes;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.uint32())
                                    message.maxFiles = value;
                                else
                                    delete message.maxFiles;
                                continue;
                            }
                        case 3: {
                                if (wireType !== 0)
                                    break;
                                if (typeof (value = reader.uint64()) === "object" ? value.low || value.high : value !== 0)
                                    message.maxTotalBytes = value;
                                else
                                    delete message.maxTotalBytes;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                UploadLimits.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                UploadLimits.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.maxBytes != null && $Object.hasOwnProperty.call(message, "maxBytes"))
                        if (!$util.isInteger(message.maxBytes) && !(message.maxBytes && $util.isInteger(message.maxBytes.low) && $util.isInteger(message.maxBytes.high)))
                            return "maxBytes: integer|Long expected";
                    if (message.maxFiles != null && $Object.hasOwnProperty.call(message, "maxFiles"))
                        if (!$util.isInteger(message.maxFiles))
                            return "maxFiles: integer expected";
                    if (message.maxTotalBytes != null && $Object.hasOwnProperty.call(message, "maxTotalBytes"))
                        if (!$util.isInteger(message.maxTotalBytes) && !(message.maxTotalBytes && $util.isInteger(message.maxTotalBytes.low) && $util.isInteger(message.maxTotalBytes.high)))
                            return "maxTotalBytes: integer|Long expected";
                    return null;
                };

                UploadLimits.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.UploadLimits)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.UploadLimits: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.UploadLimits();
                    if (object.maxBytes != null)
                        if (typeof object.maxBytes === "object" ? object.maxBytes.low || object.maxBytes.high : $Number(object.maxBytes) !== 0)
                            if ($util.Long)
                                message.maxBytes = $util.Long.fromValue(object.maxBytes, true);
                            else if (typeof object.maxBytes === "string")
                                message.maxBytes = $parseInt(object.maxBytes, 10);
                            else if (typeof object.maxBytes === "number")
                                message.maxBytes = object.maxBytes;
                            else if (typeof object.maxBytes === "object")
                                message.maxBytes = new $util.LongBits(object.maxBytes.low >>> 0, object.maxBytes.high >>> 0).toNumber(true);
                    if (object.maxFiles != null)
                        if ($Number(object.maxFiles) !== 0)
                            message.maxFiles = object.maxFiles >>> 0;
                    if (object.maxTotalBytes != null)
                        if (typeof object.maxTotalBytes === "object" ? object.maxTotalBytes.low || object.maxTotalBytes.high : $Number(object.maxTotalBytes) !== 0)
                            if ($util.Long)
                                message.maxTotalBytes = $util.Long.fromValue(object.maxTotalBytes, true);
                            else if (typeof object.maxTotalBytes === "string")
                                message.maxTotalBytes = $parseInt(object.maxTotalBytes, 10);
                            else if (typeof object.maxTotalBytes === "number")
                                message.maxTotalBytes = object.maxTotalBytes;
                            else if (typeof object.maxTotalBytes === "object")
                                message.maxTotalBytes = new $util.LongBits(object.maxTotalBytes.low >>> 0, object.maxTotalBytes.high >>> 0).toNumber(true);
                    return message;
                };

                UploadLimits.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults) {
                        if ($util.Long) {
                            var long = new $util.Long(0, 0, true);
                            object.maxBytes = options.longs === $String ? long.toString() : options.longs === $Number ? long.toNumber() : typeof $BigInt !== "undefined" && options.longs === $BigInt ? long.toBigInt() : long;
                        } else
                            object.maxBytes = options.longs === $String ? "0" : typeof $BigInt !== "undefined" && options.longs === $BigInt ? $BigInt("0") : 0;
                        object.maxFiles = 0;
                        if ($util.Long) {
                            var long = new $util.Long(0, 0, true);
                            object.maxTotalBytes = options.longs === $String ? long.toString() : options.longs === $Number ? long.toNumber() : typeof $BigInt !== "undefined" && options.longs === $BigInt ? long.toBigInt() : long;
                        } else
                            object.maxTotalBytes = options.longs === $String ? "0" : typeof $BigInt !== "undefined" && options.longs === $BigInt ? $BigInt("0") : 0;
                    }
                    if (message.maxBytes != null && $Object.hasOwnProperty.call(message, "maxBytes"))
                        if (typeof $BigInt !== "undefined" && options.longs === $BigInt)
                            object.maxBytes = typeof message.maxBytes === "number" ? $BigInt(message.maxBytes) : $util.Long.fromBits(message.maxBytes.low >>> 0, message.maxBytes.high >>> 0, true).toBigInt();
                        else if (typeof message.maxBytes === "number")
                            object.maxBytes = options.longs === $String ? $String(message.maxBytes) : message.maxBytes;
                        else
                            object.maxBytes = options.longs === $String ? $util.Long.prototype.toString.call(message.maxBytes) : options.longs === $Number ? new $util.LongBits(message.maxBytes.low >>> 0, message.maxBytes.high >>> 0).toNumber(true) : message.maxBytes;
                    if (message.maxFiles != null && $Object.hasOwnProperty.call(message, "maxFiles"))
                        object.maxFiles = message.maxFiles;
                    if (message.maxTotalBytes != null && $Object.hasOwnProperty.call(message, "maxTotalBytes"))
                        if (typeof $BigInt !== "undefined" && options.longs === $BigInt)
                            object.maxTotalBytes = typeof message.maxTotalBytes === "number" ? $BigInt(message.maxTotalBytes) : $util.Long.fromBits(message.maxTotalBytes.low >>> 0, message.maxTotalBytes.high >>> 0, true).toBigInt();
                        else if (typeof message.maxTotalBytes === "number")
                            object.maxTotalBytes = options.longs === $String ? $String(message.maxTotalBytes) : message.maxTotalBytes;
                        else
                            object.maxTotalBytes = options.longs === $String ? $util.Long.prototype.toString.call(message.maxTotalBytes) : options.longs === $Number ? new $util.LongBits(message.maxTotalBytes.low >>> 0, message.maxTotalBytes.high >>> 0).toNumber(true) : message.maxTotalBytes;
                    return object;
                };

                UploadLimits.prototype.toJSON = function() {
                    return UploadLimits.toObject(this, $protobuf.util.toJSONOptions);
                };

                UploadLimits.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.UploadLimits";
                };

                return UploadLimits;
            })();

            v1.UploadedFile = (function() {

                var UploadedFile = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                UploadedFile.prototype.image = false;
                UploadedFile.prototype.mime = "";
                UploadedFile.prototype.name = "";
                UploadedFile.prototype.path = "";
                UploadedFile.prototype.size = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                UploadedFile.prototype.storedName = "";

                UploadedFile.create = function(properties) {
                    return new UploadedFile(properties);
                };

                UploadedFile.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.image != null && $Object.hasOwnProperty.call(message, "image") && message.image !== false)
                        writer.uint32(8).bool(message.image);
                    if (message.mime != null && $Object.hasOwnProperty.call(message, "mime") && message.mime !== "")
                        writer.uint32(18).string(message.mime);
                    if (message.name != null && $Object.hasOwnProperty.call(message, "name") && message.name !== "")
                        writer.uint32(26).string(message.name);
                    if (message.path != null && $Object.hasOwnProperty.call(message, "path") && message.path !== "")
                        writer.uint32(34).string(message.path);
                    if (message.size != null && $Object.hasOwnProperty.call(message, "size") && (typeof message.size === "object" ? message.size.low || message.size.high : message.size !== 0))
                        writer.uint32(40).int64(message.size);
                    if (message.storedName != null && $Object.hasOwnProperty.call(message, "storedName") && message.storedName !== "")
                        writer.uint32(50).string(message.storedName);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                UploadedFile.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                UploadedFile.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.UploadedFile();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.bool())
                                    message.image = value;
                                else
                                    delete message.image;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.mime = value;
                                else
                                    delete message.mime;
                                continue;
                            }
                        case 3: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.name = value;
                                else
                                    delete message.name;
                                continue;
                            }
                        case 4: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.path = value;
                                else
                                    delete message.path;
                                continue;
                            }
                        case 5: {
                                if (wireType !== 0)
                                    break;
                                if (typeof (value = reader.int64()) === "object" ? value.low || value.high : value !== 0)
                                    message.size = value;
                                else
                                    delete message.size;
                                continue;
                            }
                        case 6: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.storedName = value;
                                else
                                    delete message.storedName;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                UploadedFile.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                UploadedFile.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.image != null && $Object.hasOwnProperty.call(message, "image"))
                        if (typeof message.image !== "boolean")
                            return "image: boolean expected";
                    if (message.mime != null && $Object.hasOwnProperty.call(message, "mime"))
                        if (!$util.isString(message.mime))
                            return "mime: string expected";
                    if (message.name != null && $Object.hasOwnProperty.call(message, "name"))
                        if (!$util.isString(message.name))
                            return "name: string expected";
                    if (message.path != null && $Object.hasOwnProperty.call(message, "path"))
                        if (!$util.isString(message.path))
                            return "path: string expected";
                    if (message.size != null && $Object.hasOwnProperty.call(message, "size"))
                        if (!$util.isInteger(message.size) && !(message.size && $util.isInteger(message.size.low) && $util.isInteger(message.size.high)))
                            return "size: integer|Long expected";
                    if (message.storedName != null && $Object.hasOwnProperty.call(message, "storedName"))
                        if (!$util.isString(message.storedName))
                            return "storedName: string expected";
                    return null;
                };

                UploadedFile.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.UploadedFile)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.UploadedFile: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.UploadedFile();
                    if (object.image != null)
                        if (object.image)
                            message.image = $Boolean(object.image);
                    if (object.mime != null)
                        if (typeof object.mime !== "string" || object.mime.length)
                            message.mime = $String(object.mime);
                    if (object.name != null)
                        if (typeof object.name !== "string" || object.name.length)
                            message.name = $String(object.name);
                    if (object.path != null)
                        if (typeof object.path !== "string" || object.path.length)
                            message.path = $String(object.path);
                    if (object.size != null)
                        if (typeof object.size === "object" ? object.size.low || object.size.high : $Number(object.size) !== 0)
                            if ($util.Long)
                                message.size = $util.Long.fromValue(object.size, false);
                            else if (typeof object.size === "string")
                                message.size = $parseInt(object.size, 10);
                            else if (typeof object.size === "number")
                                message.size = object.size;
                            else if (typeof object.size === "object")
                                message.size = new $util.LongBits(object.size.low >>> 0, object.size.high >>> 0).toNumber();
                    if (object.storedName != null)
                        if (typeof object.storedName !== "string" || object.storedName.length)
                            message.storedName = $String(object.storedName);
                    return message;
                };

                UploadedFile.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults) {
                        object.image = false;
                        object.mime = "";
                        object.name = "";
                        object.path = "";
                        if ($util.Long) {
                            var long = new $util.Long(0, 0, false);
                            object.size = options.longs === $String ? long.toString() : options.longs === $Number ? long.toNumber() : typeof $BigInt !== "undefined" && options.longs === $BigInt ? long.toBigInt() : long;
                        } else
                            object.size = options.longs === $String ? "0" : typeof $BigInt !== "undefined" && options.longs === $BigInt ? $BigInt("0") : 0;
                        object.storedName = "";
                    }
                    if (message.image != null && $Object.hasOwnProperty.call(message, "image"))
                        object.image = message.image;
                    if (message.mime != null && $Object.hasOwnProperty.call(message, "mime"))
                        object.mime = message.mime;
                    if (message.name != null && $Object.hasOwnProperty.call(message, "name"))
                        object.name = message.name;
                    if (message.path != null && $Object.hasOwnProperty.call(message, "path"))
                        object.path = message.path;
                    if (message.size != null && $Object.hasOwnProperty.call(message, "size"))
                        if (typeof $BigInt !== "undefined" && options.longs === $BigInt)
                            object.size = typeof message.size === "number" ? $BigInt(message.size) : $util.Long.fromBits(message.size.low >>> 0, message.size.high >>> 0, false).toBigInt();
                        else if (typeof message.size === "number")
                            object.size = options.longs === $String ? $String(message.size) : message.size;
                        else
                            object.size = options.longs === $String ? $util.Long.prototype.toString.call(message.size) : options.longs === $Number ? new $util.LongBits(message.size.low >>> 0, message.size.high >>> 0).toNumber() : message.size;
                    if (message.storedName != null && $Object.hasOwnProperty.call(message, "storedName"))
                        object.storedName = message.storedName;
                    return object;
                };

                UploadedFile.prototype.toJSON = function() {
                    return UploadedFile.toObject(this, $protobuf.util.toJSONOptions);
                };

                UploadedFile.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.UploadedFile";
                };

                return UploadedFile;
            })();

            v1.UploadResponse = (function() {

                var UploadResponse = function (properties) {
                    this.files = [];
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                UploadResponse.prototype.files = $util.emptyArray;

                UploadResponse.create = function(properties) {
                    return new UploadResponse(properties);
                };

                UploadResponse.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.files != null && message.files.length)
                        for (var i = 0; i < message.files.length; ++i)
                            $root.codexweb.v1.UploadedFile.encode(message.files[i], writer.uint32(10).fork(), _depth + 1).ldelim();
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                UploadResponse.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                UploadResponse.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.UploadResponse();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if (!(message.files && message.files.length))
                                    message.files = [];
                                message.files.push($root.codexweb.v1.UploadedFile.decode(reader, reader.size(), $undefined, _depth + 1));
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                UploadResponse.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                UploadResponse.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.files != null && $Object.hasOwnProperty.call(message, "files")) {
                        if (!$Array.isArray(message.files))
                            return "files: array expected";
                        for (var i = 0; i < message.files.length; ++i) {
                            var error = $root.codexweb.v1.UploadedFile.verify(message.files[i], _depth + 1);
                            if (error)
                                return "files." + error;
                        }
                    }
                    return null;
                };

                UploadResponse.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.UploadResponse)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.UploadResponse: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.UploadResponse();
                    if (object.files) {
                        if (!$Array.isArray(object.files))
                            throw $TypeError(".codexweb.v1.UploadResponse.files: array expected");
                        message.files = $Array(object.files.length);
                        for (var i = 0; i < object.files.length; ++i) {
                            if (!$util.isObject(object.files[i]))
                                throw $TypeError(".codexweb.v1.UploadResponse.files: object expected");
                            message.files[i] = $root.codexweb.v1.UploadedFile.fromObject(object.files[i], _depth + 1);
                        }
                    }
                    return message;
                };

                UploadResponse.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.arrays || options.defaults)
                        object.files = [];
                    if (message.files && message.files.length) {
                        object.files = $Array(message.files.length);
                        for (var j = 0; j < message.files.length; ++j)
                            object.files[j] = $root.codexweb.v1.UploadedFile.toObject(message.files[j], options, _depth + 1);
                    }
                    return object;
                };

                UploadResponse.prototype.toJSON = function() {
                    return UploadResponse.toObject(this, $protobuf.util.toJSONOptions);
                };

                UploadResponse.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.UploadResponse";
                };

                return UploadResponse;
            })();

            v1.RpcId = (function() {

                var RpcId = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                RpcId.prototype.stringValue = null;
                RpcId.prototype.numberJson = null;

                var $oneOfFields;

                $Object.defineProperty(RpcId.prototype, "value", {
                    get: $util.oneOfGetter($oneOfFields = ["stringValue", "numberJson"]),
                    set: $util.oneOfSetter($oneOfFields)
                });

                RpcId.create = function(properties) {
                    return new RpcId(properties);
                };

                RpcId.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.stringValue != null && $Object.hasOwnProperty.call(message, "stringValue"))
                        writer.uint32(10).string(message.stringValue);
                    if (message.numberJson != null && $Object.hasOwnProperty.call(message, "numberJson"))
                        writer.uint32(18).string(message.numberJson);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                RpcId.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                RpcId.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.RpcId();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                message.stringValue = reader.stringVerify();
                                message.value = "stringValue";
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                message.numberJson = reader.stringVerify();
                                message.value = "numberJson";
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                RpcId.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                RpcId.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    var properties = {};
                    if (message.stringValue != null && $Object.hasOwnProperty.call(message, "stringValue")) {
                        properties.value = 1;
                        if (!$util.isString(message.stringValue))
                            return "stringValue: string expected";
                    }
                    if (message.numberJson != null && $Object.hasOwnProperty.call(message, "numberJson")) {
                        if (properties.value === 1)
                            return "value: multiple values";
                        properties.value = 1;
                        if (!$util.isString(message.numberJson))
                            return "numberJson: string expected";
                    }
                    return null;
                };

                RpcId.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.RpcId)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.RpcId: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.RpcId();
                    if (object.stringValue != null)
                        message.stringValue = $String(object.stringValue);
                    if (object.numberJson != null)
                        message.numberJson = $String(object.numberJson);
                    return message;
                };

                RpcId.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (message.stringValue != null && $Object.hasOwnProperty.call(message, "stringValue")) {
                        object.stringValue = message.stringValue;
                        if (options.oneofs)
                            object.value = "stringValue";
                    }
                    if (message.numberJson != null && $Object.hasOwnProperty.call(message, "numberJson")) {
                        object.numberJson = message.numberJson;
                        if (options.oneofs)
                            object.value = "numberJson";
                    }
                    return object;
                };

                RpcId.prototype.toJSON = function() {
                    return RpcId.toObject(this, $protobuf.util.toJSONOptions);
                };

                RpcId.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.RpcId";
                };

                return RpcId;
            })();

            v1.RpcRequest = (function() {

                var RpcRequest = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                RpcRequest.prototype.id = null;
                RpcRequest.prototype.method = "";
                RpcRequest.prototype.params = null;
                RpcRequest.prototype.auditMetadata = null;

                RpcRequest.create = function(properties) {
                    return new RpcRequest(properties);
                };

                RpcRequest.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.id != null && $Object.hasOwnProperty.call(message, "id"))
                        $root.codexweb.v1.RpcId.encode(message.id, writer.uint32(10).fork(), _depth + 1).ldelim();
                    if (message.method != null && $Object.hasOwnProperty.call(message, "method") && message.method !== "")
                        writer.uint32(18).string(message.method);
                    if (message.params != null && $Object.hasOwnProperty.call(message, "params"))
                        $root.codexweb.v1.JsonValue.encode(message.params, writer.uint32(26).fork(), _depth + 1).ldelim();
                    if (message.auditMetadata != null && $Object.hasOwnProperty.call(message, "auditMetadata"))
                        $root.codexweb.v1.JsonValue.encode(message.auditMetadata, writer.uint32(34).fork(), _depth + 1).ldelim();
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                RpcRequest.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                RpcRequest.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.RpcRequest();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                message.id = $root.codexweb.v1.RpcId.decode(reader, reader.size(), $undefined, _depth + 1, message.id);
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.method = value;
                                else
                                    delete message.method;
                                continue;
                            }
                        case 3: {
                                if (wireType !== 2)
                                    break;
                                message.params = $root.codexweb.v1.JsonValue.decode(reader, reader.size(), $undefined, _depth + 1, message.params);
                                continue;
                            }
                        case 4: {
                                if (wireType !== 2)
                                    break;
                                message.auditMetadata = $root.codexweb.v1.JsonValue.decode(reader, reader.size(), $undefined, _depth + 1, message.auditMetadata);
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                RpcRequest.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                RpcRequest.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.id != null && $Object.hasOwnProperty.call(message, "id")) {
                        var error = $root.codexweb.v1.RpcId.verify(message.id, _depth + 1);
                        if (error)
                            return "id." + error;
                    }
                    if (message.method != null && $Object.hasOwnProperty.call(message, "method"))
                        if (!$util.isString(message.method))
                            return "method: string expected";
                    if (message.params != null && $Object.hasOwnProperty.call(message, "params")) {
                        var error = $root.codexweb.v1.JsonValue.verify(message.params, _depth + 1);
                        if (error)
                            return "params." + error;
                    }
                    if (message.auditMetadata != null && $Object.hasOwnProperty.call(message, "auditMetadata")) {
                        var error = $root.codexweb.v1.JsonValue.verify(message.auditMetadata, _depth + 1);
                        if (error)
                            return "auditMetadata." + error;
                    }
                    return null;
                };

                RpcRequest.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.RpcRequest)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.RpcRequest: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.RpcRequest();
                    if (object.id != null) {
                        if (!$util.isObject(object.id))
                            throw $TypeError(".codexweb.v1.RpcRequest.id: object expected");
                        message.id = $root.codexweb.v1.RpcId.fromObject(object.id, _depth + 1);
                    }
                    if (object.method != null)
                        if (typeof object.method !== "string" || object.method.length)
                            message.method = $String(object.method);
                    if (object.params != null) {
                        if (!$util.isObject(object.params))
                            throw $TypeError(".codexweb.v1.RpcRequest.params: object expected");
                        message.params = $root.codexweb.v1.JsonValue.fromObject(object.params, _depth + 1);
                    }
                    if (object.auditMetadata != null) {
                        if (!$util.isObject(object.auditMetadata))
                            throw $TypeError(".codexweb.v1.RpcRequest.auditMetadata: object expected");
                        message.auditMetadata = $root.codexweb.v1.JsonValue.fromObject(object.auditMetadata, _depth + 1);
                    }
                    return message;
                };

                RpcRequest.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults) {
                        object.id = null;
                        object.method = "";
                        object.params = null;
                        object.auditMetadata = null;
                    }
                    if (message.id != null && $Object.hasOwnProperty.call(message, "id"))
                        object.id = $root.codexweb.v1.RpcId.toObject(message.id, options, _depth + 1);
                    if (message.method != null && $Object.hasOwnProperty.call(message, "method"))
                        object.method = message.method;
                    if (message.params != null && $Object.hasOwnProperty.call(message, "params"))
                        object.params = $root.codexweb.v1.JsonValue.toObject(message.params, options, _depth + 1);
                    if (message.auditMetadata != null && $Object.hasOwnProperty.call(message, "auditMetadata"))
                        object.auditMetadata = $root.codexweb.v1.JsonValue.toObject(message.auditMetadata, options, _depth + 1);
                    return object;
                };

                RpcRequest.prototype.toJSON = function() {
                    return RpcRequest.toObject(this, $protobuf.util.toJSONOptions);
                };

                RpcRequest.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.RpcRequest";
                };

                return RpcRequest;
            })();

            v1.RpcError = (function() {

                var RpcError = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                RpcError.prototype.codeJson = "";
                RpcError.prototype.message = "";
                RpcError.prototype.data = null;

                RpcError.create = function(properties) {
                    return new RpcError(properties);
                };

                RpcError.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.codeJson != null && $Object.hasOwnProperty.call(message, "codeJson") && message.codeJson !== "")
                        writer.uint32(10).string(message.codeJson);
                    if (message.message != null && $Object.hasOwnProperty.call(message, "message") && message.message !== "")
                        writer.uint32(18).string(message.message);
                    if (message.data != null && $Object.hasOwnProperty.call(message, "data"))
                        $root.codexweb.v1.JsonValue.encode(message.data, writer.uint32(26).fork(), _depth + 1).ldelim();
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                RpcError.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                RpcError.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.RpcError();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.codeJson = value;
                                else
                                    delete message.codeJson;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.message = value;
                                else
                                    delete message.message;
                                continue;
                            }
                        case 3: {
                                if (wireType !== 2)
                                    break;
                                message.data = $root.codexweb.v1.JsonValue.decode(reader, reader.size(), $undefined, _depth + 1, message.data);
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                RpcError.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                RpcError.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.codeJson != null && $Object.hasOwnProperty.call(message, "codeJson"))
                        if (!$util.isString(message.codeJson))
                            return "codeJson: string expected";
                    if (message.message != null && $Object.hasOwnProperty.call(message, "message"))
                        if (!$util.isString(message.message))
                            return "message: string expected";
                    if (message.data != null && $Object.hasOwnProperty.call(message, "data")) {
                        var error = $root.codexweb.v1.JsonValue.verify(message.data, _depth + 1);
                        if (error)
                            return "data." + error;
                    }
                    return null;
                };

                RpcError.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.RpcError)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.RpcError: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.RpcError();
                    if (object.codeJson != null)
                        if (typeof object.codeJson !== "string" || object.codeJson.length)
                            message.codeJson = $String(object.codeJson);
                    if (object.message != null)
                        if (typeof object.message !== "string" || object.message.length)
                            message.message = $String(object.message);
                    if (object.data != null) {
                        if (!$util.isObject(object.data))
                            throw $TypeError(".codexweb.v1.RpcError.data: object expected");
                        message.data = $root.codexweb.v1.JsonValue.fromObject(object.data, _depth + 1);
                    }
                    return message;
                };

                RpcError.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults) {
                        object.codeJson = "";
                        object.message = "";
                        object.data = null;
                    }
                    if (message.codeJson != null && $Object.hasOwnProperty.call(message, "codeJson"))
                        object.codeJson = message.codeJson;
                    if (message.message != null && $Object.hasOwnProperty.call(message, "message"))
                        object.message = message.message;
                    if (message.data != null && $Object.hasOwnProperty.call(message, "data"))
                        object.data = $root.codexweb.v1.JsonValue.toObject(message.data, options, _depth + 1);
                    return object;
                };

                RpcError.prototype.toJSON = function() {
                    return RpcError.toObject(this, $protobuf.util.toJSONOptions);
                };

                RpcError.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.RpcError";
                };

                return RpcError;
            })();

            v1.RpcResponse = (function() {

                var RpcResponse = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                RpcResponse.prototype.id = null;
                RpcResponse.prototype.result = null;
                RpcResponse.prototype.error = null;

                var $oneOfFields;

                $Object.defineProperty(RpcResponse.prototype, "outcome", {
                    get: $util.oneOfGetter($oneOfFields = ["result", "error"]),
                    set: $util.oneOfSetter($oneOfFields)
                });

                RpcResponse.create = function(properties) {
                    return new RpcResponse(properties);
                };

                RpcResponse.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.id != null && $Object.hasOwnProperty.call(message, "id"))
                        $root.codexweb.v1.RpcId.encode(message.id, writer.uint32(10).fork(), _depth + 1).ldelim();
                    if (message.result != null && $Object.hasOwnProperty.call(message, "result"))
                        $root.codexweb.v1.JsonValue.encode(message.result, writer.uint32(18).fork(), _depth + 1).ldelim();
                    if (message.error != null && $Object.hasOwnProperty.call(message, "error"))
                        $root.codexweb.v1.RpcError.encode(message.error, writer.uint32(26).fork(), _depth + 1).ldelim();
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                RpcResponse.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                RpcResponse.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.RpcResponse();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                message.id = $root.codexweb.v1.RpcId.decode(reader, reader.size(), $undefined, _depth + 1, message.id);
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                message.result = $root.codexweb.v1.JsonValue.decode(reader, reader.size(), $undefined, _depth + 1, message.result);
                                message.outcome = "result";
                                continue;
                            }
                        case 3: {
                                if (wireType !== 2)
                                    break;
                                message.error = $root.codexweb.v1.RpcError.decode(reader, reader.size(), $undefined, _depth + 1, message.error);
                                message.outcome = "error";
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                RpcResponse.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                RpcResponse.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    var properties = {};
                    if (message.id != null && $Object.hasOwnProperty.call(message, "id")) {
                        var error = $root.codexweb.v1.RpcId.verify(message.id, _depth + 1);
                        if (error)
                            return "id." + error;
                    }
                    if (message.result != null && $Object.hasOwnProperty.call(message, "result")) {
                        properties.outcome = 1;
                        {
                            var error = $root.codexweb.v1.JsonValue.verify(message.result, _depth + 1);
                            if (error)
                                return "result." + error;
                        }
                    }
                    if (message.error != null && $Object.hasOwnProperty.call(message, "error")) {
                        if (properties.outcome === 1)
                            return "outcome: multiple values";
                        properties.outcome = 1;
                        {
                            var error = $root.codexweb.v1.RpcError.verify(message.error, _depth + 1);
                            if (error)
                                return "error." + error;
                        }
                    }
                    return null;
                };

                RpcResponse.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.RpcResponse)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.RpcResponse: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.RpcResponse();
                    if (object.id != null) {
                        if (!$util.isObject(object.id))
                            throw $TypeError(".codexweb.v1.RpcResponse.id: object expected");
                        message.id = $root.codexweb.v1.RpcId.fromObject(object.id, _depth + 1);
                    }
                    if (object.result != null) {
                        if (!$util.isObject(object.result))
                            throw $TypeError(".codexweb.v1.RpcResponse.result: object expected");
                        message.result = $root.codexweb.v1.JsonValue.fromObject(object.result, _depth + 1);
                    }
                    if (object.error != null) {
                        if (!$util.isObject(object.error))
                            throw $TypeError(".codexweb.v1.RpcResponse.error: object expected");
                        message.error = $root.codexweb.v1.RpcError.fromObject(object.error, _depth + 1);
                    }
                    return message;
                };

                RpcResponse.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults)
                        object.id = null;
                    if (message.id != null && $Object.hasOwnProperty.call(message, "id"))
                        object.id = $root.codexweb.v1.RpcId.toObject(message.id, options, _depth + 1);
                    if (message.result != null && $Object.hasOwnProperty.call(message, "result")) {
                        object.result = $root.codexweb.v1.JsonValue.toObject(message.result, options, _depth + 1);
                        if (options.oneofs)
                            object.outcome = "result";
                    }
                    if (message.error != null && $Object.hasOwnProperty.call(message, "error")) {
                        object.error = $root.codexweb.v1.RpcError.toObject(message.error, options, _depth + 1);
                        if (options.oneofs)
                            object.outcome = "error";
                    }
                    return object;
                };

                RpcResponse.prototype.toJSON = function() {
                    return RpcResponse.toObject(this, $protobuf.util.toJSONOptions);
                };

                RpcResponse.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.RpcResponse";
                };

                return RpcResponse;
            })();

            v1.RpcNotification = (function() {

                var RpcNotification = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                RpcNotification.prototype.method = "";
                RpcNotification.prototype.params = null;

                RpcNotification.create = function(properties) {
                    return new RpcNotification(properties);
                };

                RpcNotification.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.method != null && $Object.hasOwnProperty.call(message, "method") && message.method !== "")
                        writer.uint32(10).string(message.method);
                    if (message.params != null && $Object.hasOwnProperty.call(message, "params"))
                        $root.codexweb.v1.JsonValue.encode(message.params, writer.uint32(18).fork(), _depth + 1).ldelim();
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                RpcNotification.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                RpcNotification.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.RpcNotification();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.method = value;
                                else
                                    delete message.method;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                message.params = $root.codexweb.v1.JsonValue.decode(reader, reader.size(), $undefined, _depth + 1, message.params);
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                RpcNotification.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                RpcNotification.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.method != null && $Object.hasOwnProperty.call(message, "method"))
                        if (!$util.isString(message.method))
                            return "method: string expected";
                    if (message.params != null && $Object.hasOwnProperty.call(message, "params")) {
                        var error = $root.codexweb.v1.JsonValue.verify(message.params, _depth + 1);
                        if (error)
                            return "params." + error;
                    }
                    return null;
                };

                RpcNotification.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.RpcNotification)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.RpcNotification: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.RpcNotification();
                    if (object.method != null)
                        if (typeof object.method !== "string" || object.method.length)
                            message.method = $String(object.method);
                    if (object.params != null) {
                        if (!$util.isObject(object.params))
                            throw $TypeError(".codexweb.v1.RpcNotification.params: object expected");
                        message.params = $root.codexweb.v1.JsonValue.fromObject(object.params, _depth + 1);
                    }
                    return message;
                };

                RpcNotification.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults) {
                        object.method = "";
                        object.params = null;
                    }
                    if (message.method != null && $Object.hasOwnProperty.call(message, "method"))
                        object.method = message.method;
                    if (message.params != null && $Object.hasOwnProperty.call(message, "params"))
                        object.params = $root.codexweb.v1.JsonValue.toObject(message.params, options, _depth + 1);
                    return object;
                };

                RpcNotification.prototype.toJSON = function() {
                    return RpcNotification.toObject(this, $protobuf.util.toJSONOptions);
                };

                RpcNotification.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.RpcNotification";
                };

                return RpcNotification;
            })();

            v1.LocalEvent = (function() {

                var LocalEvent = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                LocalEvent.prototype.method = "";
                LocalEvent.prototype.params = null;

                LocalEvent.create = function(properties) {
                    return new LocalEvent(properties);
                };

                LocalEvent.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.method != null && $Object.hasOwnProperty.call(message, "method") && message.method !== "")
                        writer.uint32(10).string(message.method);
                    if (message.params != null && $Object.hasOwnProperty.call(message, "params"))
                        $root.codexweb.v1.JsonValue.encode(message.params, writer.uint32(18).fork(), _depth + 1).ldelim();
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                LocalEvent.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                LocalEvent.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.LocalEvent();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.method = value;
                                else
                                    delete message.method;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                message.params = $root.codexweb.v1.JsonValue.decode(reader, reader.size(), $undefined, _depth + 1, message.params);
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                LocalEvent.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                LocalEvent.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.method != null && $Object.hasOwnProperty.call(message, "method"))
                        if (!$util.isString(message.method))
                            return "method: string expected";
                    if (message.params != null && $Object.hasOwnProperty.call(message, "params")) {
                        var error = $root.codexweb.v1.JsonValue.verify(message.params, _depth + 1);
                        if (error)
                            return "params." + error;
                    }
                    return null;
                };

                LocalEvent.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.LocalEvent)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.LocalEvent: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.LocalEvent();
                    if (object.method != null)
                        if (typeof object.method !== "string" || object.method.length)
                            message.method = $String(object.method);
                    if (object.params != null) {
                        if (!$util.isObject(object.params))
                            throw $TypeError(".codexweb.v1.LocalEvent.params: object expected");
                        message.params = $root.codexweb.v1.JsonValue.fromObject(object.params, _depth + 1);
                    }
                    return message;
                };

                LocalEvent.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults) {
                        object.method = "";
                        object.params = null;
                    }
                    if (message.method != null && $Object.hasOwnProperty.call(message, "method"))
                        object.method = message.method;
                    if (message.params != null && $Object.hasOwnProperty.call(message, "params"))
                        object.params = $root.codexweb.v1.JsonValue.toObject(message.params, options, _depth + 1);
                    return object;
                };

                LocalEvent.prototype.toJSON = function() {
                    return LocalEvent.toObject(this, $protobuf.util.toJSONOptions);
                };

                LocalEvent.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.LocalEvent";
                };

                return LocalEvent;
            })();

            v1.WebSocketEnvelope = (function() {

                var WebSocketEnvelope = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                WebSocketEnvelope.prototype.version = 0;
                WebSocketEnvelope.prototype.request = null;
                WebSocketEnvelope.prototype.response = null;
                WebSocketEnvelope.prototype.notification = null;
                WebSocketEnvelope.prototype.localEvent = null;
                WebSocketEnvelope.prototype.error = null;

                var $oneOfFields;

                $Object.defineProperty(WebSocketEnvelope.prototype, "payload", {
                    get: $util.oneOfGetter($oneOfFields = ["request", "response", "notification", "localEvent", "error"]),
                    set: $util.oneOfSetter($oneOfFields)
                });

                WebSocketEnvelope.create = function(properties) {
                    return new WebSocketEnvelope(properties);
                };

                WebSocketEnvelope.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.version != null && $Object.hasOwnProperty.call(message, "version") && message.version !== 0)
                        writer.uint32(8).uint32(message.version);
                    if (message.request != null && $Object.hasOwnProperty.call(message, "request"))
                        $root.codexweb.v1.RpcRequest.encode(message.request, writer.uint32(18).fork(), _depth + 1).ldelim();
                    if (message.response != null && $Object.hasOwnProperty.call(message, "response"))
                        $root.codexweb.v1.RpcResponse.encode(message.response, writer.uint32(26).fork(), _depth + 1).ldelim();
                    if (message.notification != null && $Object.hasOwnProperty.call(message, "notification"))
                        $root.codexweb.v1.RpcNotification.encode(message.notification, writer.uint32(34).fork(), _depth + 1).ldelim();
                    if (message.localEvent != null && $Object.hasOwnProperty.call(message, "localEvent"))
                        $root.codexweb.v1.LocalEvent.encode(message.localEvent, writer.uint32(42).fork(), _depth + 1).ldelim();
                    if (message.error != null && $Object.hasOwnProperty.call(message, "error"))
                        $root.codexweb.v1.ApiError.encode(message.error, writer.uint32(50).fork(), _depth + 1).ldelim();
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                WebSocketEnvelope.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                WebSocketEnvelope.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.WebSocketEnvelope();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.uint32())
                                    message.version = value;
                                else
                                    delete message.version;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                message.request = $root.codexweb.v1.RpcRequest.decode(reader, reader.size(), $undefined, _depth + 1, message.request);
                                message.payload = "request";
                                continue;
                            }
                        case 3: {
                                if (wireType !== 2)
                                    break;
                                message.response = $root.codexweb.v1.RpcResponse.decode(reader, reader.size(), $undefined, _depth + 1, message.response);
                                message.payload = "response";
                                continue;
                            }
                        case 4: {
                                if (wireType !== 2)
                                    break;
                                message.notification = $root.codexweb.v1.RpcNotification.decode(reader, reader.size(), $undefined, _depth + 1, message.notification);
                                message.payload = "notification";
                                continue;
                            }
                        case 5: {
                                if (wireType !== 2)
                                    break;
                                message.localEvent = $root.codexweb.v1.LocalEvent.decode(reader, reader.size(), $undefined, _depth + 1, message.localEvent);
                                message.payload = "localEvent";
                                continue;
                            }
                        case 6: {
                                if (wireType !== 2)
                                    break;
                                message.error = $root.codexweb.v1.ApiError.decode(reader, reader.size(), $undefined, _depth + 1, message.error);
                                message.payload = "error";
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                WebSocketEnvelope.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                WebSocketEnvelope.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    var properties = {};
                    if (message.version != null && $Object.hasOwnProperty.call(message, "version"))
                        if (!$util.isInteger(message.version))
                            return "version: integer expected";
                    if (message.request != null && $Object.hasOwnProperty.call(message, "request")) {
                        properties.payload = 1;
                        {
                            var error = $root.codexweb.v1.RpcRequest.verify(message.request, _depth + 1);
                            if (error)
                                return "request." + error;
                        }
                    }
                    if (message.response != null && $Object.hasOwnProperty.call(message, "response")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            var error = $root.codexweb.v1.RpcResponse.verify(message.response, _depth + 1);
                            if (error)
                                return "response." + error;
                        }
                    }
                    if (message.notification != null && $Object.hasOwnProperty.call(message, "notification")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            var error = $root.codexweb.v1.RpcNotification.verify(message.notification, _depth + 1);
                            if (error)
                                return "notification." + error;
                        }
                    }
                    if (message.localEvent != null && $Object.hasOwnProperty.call(message, "localEvent")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            var error = $root.codexweb.v1.LocalEvent.verify(message.localEvent, _depth + 1);
                            if (error)
                                return "localEvent." + error;
                        }
                    }
                    if (message.error != null && $Object.hasOwnProperty.call(message, "error")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            var error = $root.codexweb.v1.ApiError.verify(message.error, _depth + 1);
                            if (error)
                                return "error." + error;
                        }
                    }
                    return null;
                };

                WebSocketEnvelope.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.WebSocketEnvelope)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.WebSocketEnvelope: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.WebSocketEnvelope();
                    if (object.version != null)
                        if ($Number(object.version) !== 0)
                            message.version = object.version >>> 0;
                    if (object.request != null) {
                        if (!$util.isObject(object.request))
                            throw $TypeError(".codexweb.v1.WebSocketEnvelope.request: object expected");
                        message.request = $root.codexweb.v1.RpcRequest.fromObject(object.request, _depth + 1);
                    }
                    if (object.response != null) {
                        if (!$util.isObject(object.response))
                            throw $TypeError(".codexweb.v1.WebSocketEnvelope.response: object expected");
                        message.response = $root.codexweb.v1.RpcResponse.fromObject(object.response, _depth + 1);
                    }
                    if (object.notification != null) {
                        if (!$util.isObject(object.notification))
                            throw $TypeError(".codexweb.v1.WebSocketEnvelope.notification: object expected");
                        message.notification = $root.codexweb.v1.RpcNotification.fromObject(object.notification, _depth + 1);
                    }
                    if (object.localEvent != null) {
                        if (!$util.isObject(object.localEvent))
                            throw $TypeError(".codexweb.v1.WebSocketEnvelope.localEvent: object expected");
                        message.localEvent = $root.codexweb.v1.LocalEvent.fromObject(object.localEvent, _depth + 1);
                    }
                    if (object.error != null) {
                        if (!$util.isObject(object.error))
                            throw $TypeError(".codexweb.v1.WebSocketEnvelope.error: object expected");
                        message.error = $root.codexweb.v1.ApiError.fromObject(object.error, _depth + 1);
                    }
                    return message;
                };

                WebSocketEnvelope.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults)
                        object.version = 0;
                    if (message.version != null && $Object.hasOwnProperty.call(message, "version"))
                        object.version = message.version;
                    if (message.request != null && $Object.hasOwnProperty.call(message, "request")) {
                        object.request = $root.codexweb.v1.RpcRequest.toObject(message.request, options, _depth + 1);
                        if (options.oneofs)
                            object.payload = "request";
                    }
                    if (message.response != null && $Object.hasOwnProperty.call(message, "response")) {
                        object.response = $root.codexweb.v1.RpcResponse.toObject(message.response, options, _depth + 1);
                        if (options.oneofs)
                            object.payload = "response";
                    }
                    if (message.notification != null && $Object.hasOwnProperty.call(message, "notification")) {
                        object.notification = $root.codexweb.v1.RpcNotification.toObject(message.notification, options, _depth + 1);
                        if (options.oneofs)
                            object.payload = "notification";
                    }
                    if (message.localEvent != null && $Object.hasOwnProperty.call(message, "localEvent")) {
                        object.localEvent = $root.codexweb.v1.LocalEvent.toObject(message.localEvent, options, _depth + 1);
                        if (options.oneofs)
                            object.payload = "localEvent";
                    }
                    if (message.error != null && $Object.hasOwnProperty.call(message, "error")) {
                        object.error = $root.codexweb.v1.ApiError.toObject(message.error, options, _depth + 1);
                        if (options.oneofs)
                            object.payload = "error";
                    }
                    return object;
                };

                WebSocketEnvelope.prototype.toJSON = function() {
                    return WebSocketEnvelope.toObject(this, $protobuf.util.toJSONOptions);
                };

                WebSocketEnvelope.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.WebSocketEnvelope";
                };

                return WebSocketEnvelope;
            })();

            v1.AuthSessionRequest = (function() {

                var AuthSessionRequest = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                AuthSessionRequest.prototype.code = "";

                AuthSessionRequest.create = function(properties) {
                    return new AuthSessionRequest(properties);
                };

                AuthSessionRequest.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.code != null && $Object.hasOwnProperty.call(message, "code") && message.code !== "")
                        writer.uint32(10).string(message.code);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                AuthSessionRequest.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                AuthSessionRequest.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.AuthSessionRequest();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.code = value;
                                else
                                    delete message.code;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                AuthSessionRequest.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                AuthSessionRequest.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.code != null && $Object.hasOwnProperty.call(message, "code"))
                        if (!$util.isString(message.code))
                            return "code: string expected";
                    return null;
                };

                AuthSessionRequest.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.AuthSessionRequest)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.AuthSessionRequest: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.AuthSessionRequest();
                    if (object.code != null)
                        if (typeof object.code !== "string" || object.code.length)
                            message.code = $String(object.code);
                    return message;
                };

                AuthSessionRequest.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults)
                        object.code = "";
                    if (message.code != null && $Object.hasOwnProperty.call(message, "code"))
                        object.code = message.code;
                    return object;
                };

                AuthSessionRequest.prototype.toJSON = function() {
                    return AuthSessionRequest.toObject(this, $protobuf.util.toJSONOptions);
                };

                AuthSessionRequest.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.AuthSessionRequest";
                };

                return AuthSessionRequest;
            })();

            v1.AuthSessionResponse = (function() {

                var AuthSessionResponse = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                AuthSessionResponse.prototype.ok = false;

                AuthSessionResponse.create = function(properties) {
                    return new AuthSessionResponse(properties);
                };

                AuthSessionResponse.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.ok != null && $Object.hasOwnProperty.call(message, "ok") && message.ok !== false)
                        writer.uint32(8).bool(message.ok);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                AuthSessionResponse.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                AuthSessionResponse.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.AuthSessionResponse();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.bool())
                                    message.ok = value;
                                else
                                    delete message.ok;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                AuthSessionResponse.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                AuthSessionResponse.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.ok != null && $Object.hasOwnProperty.call(message, "ok"))
                        if (typeof message.ok !== "boolean")
                            return "ok: boolean expected";
                    return null;
                };

                AuthSessionResponse.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.AuthSessionResponse)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.AuthSessionResponse: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.AuthSessionResponse();
                    if (object.ok != null)
                        if (object.ok)
                            message.ok = $Boolean(object.ok);
                    return message;
                };

                AuthSessionResponse.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults)
                        object.ok = false;
                    if (message.ok != null && $Object.hasOwnProperty.call(message, "ok"))
                        object.ok = message.ok;
                    return object;
                };

                AuthSessionResponse.prototype.toJSON = function() {
                    return AuthSessionResponse.toObject(this, $protobuf.util.toJSONOptions);
                };

                AuthSessionResponse.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.AuthSessionResponse";
                };

                return AuthSessionResponse;
            })();

            v1.TagInfo = (function() {

                var TagInfo = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                TagInfo.prototype.id = "";
                TagInfo.prototype.name = "";
                TagInfo.prototype.color = "";

                TagInfo.create = function(properties) {
                    return new TagInfo(properties);
                };

                TagInfo.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.id != null && $Object.hasOwnProperty.call(message, "id") && message.id !== "")
                        writer.uint32(10).string(message.id);
                    if (message.name != null && $Object.hasOwnProperty.call(message, "name") && message.name !== "")
                        writer.uint32(18).string(message.name);
                    if (message.color != null && $Object.hasOwnProperty.call(message, "color") && message.color !== "")
                        writer.uint32(26).string(message.color);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                TagInfo.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                TagInfo.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.TagInfo();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.id = value;
                                else
                                    delete message.id;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.name = value;
                                else
                                    delete message.name;
                                continue;
                            }
                        case 3: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.color = value;
                                else
                                    delete message.color;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                TagInfo.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                TagInfo.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.id != null && $Object.hasOwnProperty.call(message, "id"))
                        if (!$util.isString(message.id))
                            return "id: string expected";
                    if (message.name != null && $Object.hasOwnProperty.call(message, "name"))
                        if (!$util.isString(message.name))
                            return "name: string expected";
                    if (message.color != null && $Object.hasOwnProperty.call(message, "color"))
                        if (!$util.isString(message.color))
                            return "color: string expected";
                    return null;
                };

                TagInfo.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.TagInfo)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.TagInfo: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.TagInfo();
                    if (object.id != null)
                        if (typeof object.id !== "string" || object.id.length)
                            message.id = $String(object.id);
                    if (object.name != null)
                        if (typeof object.name !== "string" || object.name.length)
                            message.name = $String(object.name);
                    if (object.color != null)
                        if (typeof object.color !== "string" || object.color.length)
                            message.color = $String(object.color);
                    return message;
                };

                TagInfo.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults) {
                        object.id = "";
                        object.name = "";
                        object.color = "";
                    }
                    if (message.id != null && $Object.hasOwnProperty.call(message, "id"))
                        object.id = message.id;
                    if (message.name != null && $Object.hasOwnProperty.call(message, "name"))
                        object.name = message.name;
                    if (message.color != null && $Object.hasOwnProperty.call(message, "color"))
                        object.color = message.color;
                    return object;
                };

                TagInfo.prototype.toJSON = function() {
                    return TagInfo.toObject(this, $protobuf.util.toJSONOptions);
                };

                TagInfo.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.TagInfo";
                };

                return TagInfo;
            })();

            v1.ThreadTagAssignment = (function() {

                var ThreadTagAssignment = function (properties) {
                    this.tagIds = [];
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                ThreadTagAssignment.prototype.threadId = "";
                ThreadTagAssignment.prototype.tagIds = $util.emptyArray;

                ThreadTagAssignment.create = function(properties) {
                    return new ThreadTagAssignment(properties);
                };

                ThreadTagAssignment.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId") && message.threadId !== "")
                        writer.uint32(10).string(message.threadId);
                    if (message.tagIds != null && message.tagIds.length)
                        for (var i = 0; i < message.tagIds.length; ++i)
                            writer.uint32(18).string(message.tagIds[i]);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                ThreadTagAssignment.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                ThreadTagAssignment.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.ThreadTagAssignment();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.threadId = value;
                                else
                                    delete message.threadId;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                if (!(message.tagIds && message.tagIds.length))
                                    message.tagIds = [];
                                message.tagIds.push(reader.stringVerify());
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                ThreadTagAssignment.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                ThreadTagAssignment.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId"))
                        if (!$util.isString(message.threadId))
                            return "threadId: string expected";
                    if (message.tagIds != null && $Object.hasOwnProperty.call(message, "tagIds")) {
                        if (!$Array.isArray(message.tagIds))
                            return "tagIds: array expected";
                        for (var i = 0; i < message.tagIds.length; ++i)
                            if (!$util.isString(message.tagIds[i]))
                                return "tagIds: string[] expected";
                    }
                    return null;
                };

                ThreadTagAssignment.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.ThreadTagAssignment)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.ThreadTagAssignment: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.ThreadTagAssignment();
                    if (object.threadId != null)
                        if (typeof object.threadId !== "string" || object.threadId.length)
                            message.threadId = $String(object.threadId);
                    if (object.tagIds) {
                        if (!$Array.isArray(object.tagIds))
                            throw $TypeError(".codexweb.v1.ThreadTagAssignment.tagIds: array expected");
                        message.tagIds = $Array(object.tagIds.length);
                        for (var i = 0; i < object.tagIds.length; ++i)
                            message.tagIds[i] = $String(object.tagIds[i]);
                    }
                    return message;
                };

                ThreadTagAssignment.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.arrays || options.defaults)
                        object.tagIds = [];
                    if (options.defaults)
                        object.threadId = "";
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId"))
                        object.threadId = message.threadId;
                    if (message.tagIds && message.tagIds.length) {
                        object.tagIds = $Array(message.tagIds.length);
                        for (var j = 0; j < message.tagIds.length; ++j)
                            object.tagIds[j] = message.tagIds[j];
                    }
                    return object;
                };

                ThreadTagAssignment.prototype.toJSON = function() {
                    return ThreadTagAssignment.toObject(this, $protobuf.util.toJSONOptions);
                };

                ThreadTagAssignment.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.ThreadTagAssignment";
                };

                return ThreadTagAssignment;
            })();

            v1.TagsResponse = (function() {

                var TagsResponse = function (properties) {
                    this.tags = [];
                    this.assignments = [];
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                TagsResponse.prototype.storeId = "";
                TagsResponse.prototype.revision = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                TagsResponse.prototype.tags = $util.emptyArray;
                TagsResponse.prototype.assignments = $util.emptyArray;
                TagsResponse.prototype.affectedConversations = 0;

                TagsResponse.create = function(properties) {
                    return new TagsResponse(properties);
                };

                TagsResponse.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.storeId != null && $Object.hasOwnProperty.call(message, "storeId") && message.storeId !== "")
                        writer.uint32(10).string(message.storeId);
                    if (message.revision != null && $Object.hasOwnProperty.call(message, "revision") && (typeof message.revision === "object" ? message.revision.low || message.revision.high : message.revision !== 0))
                        writer.uint32(16).int64(message.revision);
                    if (message.tags != null && message.tags.length)
                        for (var i = 0; i < message.tags.length; ++i)
                            $root.codexweb.v1.TagInfo.encode(message.tags[i], writer.uint32(26).fork(), _depth + 1).ldelim();
                    if (message.assignments != null && message.assignments.length)
                        for (var i = 0; i < message.assignments.length; ++i)
                            $root.codexweb.v1.ThreadTagAssignment.encode(message.assignments[i], writer.uint32(34).fork(), _depth + 1).ldelim();
                    if (message.affectedConversations != null && $Object.hasOwnProperty.call(message, "affectedConversations") && message.affectedConversations !== 0)
                        writer.uint32(40).uint32(message.affectedConversations);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                TagsResponse.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                TagsResponse.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.TagsResponse();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.storeId = value;
                                else
                                    delete message.storeId;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 0)
                                    break;
                                if (typeof (value = reader.int64()) === "object" ? value.low || value.high : value !== 0)
                                    message.revision = value;
                                else
                                    delete message.revision;
                                continue;
                            }
                        case 3: {
                                if (wireType !== 2)
                                    break;
                                if (!(message.tags && message.tags.length))
                                    message.tags = [];
                                message.tags.push($root.codexweb.v1.TagInfo.decode(reader, reader.size(), $undefined, _depth + 1));
                                continue;
                            }
                        case 4: {
                                if (wireType !== 2)
                                    break;
                                if (!(message.assignments && message.assignments.length))
                                    message.assignments = [];
                                message.assignments.push($root.codexweb.v1.ThreadTagAssignment.decode(reader, reader.size(), $undefined, _depth + 1));
                                continue;
                            }
                        case 5: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.uint32())
                                    message.affectedConversations = value;
                                else
                                    delete message.affectedConversations;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                TagsResponse.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                TagsResponse.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.storeId != null && $Object.hasOwnProperty.call(message, "storeId"))
                        if (!$util.isString(message.storeId))
                            return "storeId: string expected";
                    if (message.revision != null && $Object.hasOwnProperty.call(message, "revision"))
                        if (!$util.isInteger(message.revision) && !(message.revision && $util.isInteger(message.revision.low) && $util.isInteger(message.revision.high)))
                            return "revision: integer|Long expected";
                    if (message.tags != null && $Object.hasOwnProperty.call(message, "tags")) {
                        if (!$Array.isArray(message.tags))
                            return "tags: array expected";
                        for (var i = 0; i < message.tags.length; ++i) {
                            var error = $root.codexweb.v1.TagInfo.verify(message.tags[i], _depth + 1);
                            if (error)
                                return "tags." + error;
                        }
                    }
                    if (message.assignments != null && $Object.hasOwnProperty.call(message, "assignments")) {
                        if (!$Array.isArray(message.assignments))
                            return "assignments: array expected";
                        for (var i = 0; i < message.assignments.length; ++i) {
                            var error = $root.codexweb.v1.ThreadTagAssignment.verify(message.assignments[i], _depth + 1);
                            if (error)
                                return "assignments." + error;
                        }
                    }
                    if (message.affectedConversations != null && $Object.hasOwnProperty.call(message, "affectedConversations"))
                        if (!$util.isInteger(message.affectedConversations))
                            return "affectedConversations: integer expected";
                    return null;
                };

                TagsResponse.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.TagsResponse)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.TagsResponse: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.TagsResponse();
                    if (object.storeId != null)
                        if (typeof object.storeId !== "string" || object.storeId.length)
                            message.storeId = $String(object.storeId);
                    if (object.revision != null)
                        if (typeof object.revision === "object" ? object.revision.low || object.revision.high : $Number(object.revision) !== 0)
                            if ($util.Long)
                                message.revision = $util.Long.fromValue(object.revision, false);
                            else if (typeof object.revision === "string")
                                message.revision = $parseInt(object.revision, 10);
                            else if (typeof object.revision === "number")
                                message.revision = object.revision;
                            else if (typeof object.revision === "object")
                                message.revision = new $util.LongBits(object.revision.low >>> 0, object.revision.high >>> 0).toNumber();
                    if (object.tags) {
                        if (!$Array.isArray(object.tags))
                            throw $TypeError(".codexweb.v1.TagsResponse.tags: array expected");
                        message.tags = $Array(object.tags.length);
                        for (var i = 0; i < object.tags.length; ++i) {
                            if (!$util.isObject(object.tags[i]))
                                throw $TypeError(".codexweb.v1.TagsResponse.tags: object expected");
                            message.tags[i] = $root.codexweb.v1.TagInfo.fromObject(object.tags[i], _depth + 1);
                        }
                    }
                    if (object.assignments) {
                        if (!$Array.isArray(object.assignments))
                            throw $TypeError(".codexweb.v1.TagsResponse.assignments: array expected");
                        message.assignments = $Array(object.assignments.length);
                        for (var i = 0; i < object.assignments.length; ++i) {
                            if (!$util.isObject(object.assignments[i]))
                                throw $TypeError(".codexweb.v1.TagsResponse.assignments: object expected");
                            message.assignments[i] = $root.codexweb.v1.ThreadTagAssignment.fromObject(object.assignments[i], _depth + 1);
                        }
                    }
                    if (object.affectedConversations != null)
                        if ($Number(object.affectedConversations) !== 0)
                            message.affectedConversations = object.affectedConversations >>> 0;
                    return message;
                };

                TagsResponse.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.arrays || options.defaults) {
                        object.tags = [];
                        object.assignments = [];
                    }
                    if (options.defaults) {
                        object.storeId = "";
                        if ($util.Long) {
                            var long = new $util.Long(0, 0, false);
                            object.revision = options.longs === $String ? long.toString() : options.longs === $Number ? long.toNumber() : typeof $BigInt !== "undefined" && options.longs === $BigInt ? long.toBigInt() : long;
                        } else
                            object.revision = options.longs === $String ? "0" : typeof $BigInt !== "undefined" && options.longs === $BigInt ? $BigInt("0") : 0;
                        object.affectedConversations = 0;
                    }
                    if (message.storeId != null && $Object.hasOwnProperty.call(message, "storeId"))
                        object.storeId = message.storeId;
                    if (message.revision != null && $Object.hasOwnProperty.call(message, "revision"))
                        if (typeof $BigInt !== "undefined" && options.longs === $BigInt)
                            object.revision = typeof message.revision === "number" ? $BigInt(message.revision) : $util.Long.fromBits(message.revision.low >>> 0, message.revision.high >>> 0, false).toBigInt();
                        else if (typeof message.revision === "number")
                            object.revision = options.longs === $String ? $String(message.revision) : message.revision;
                        else
                            object.revision = options.longs === $String ? $util.Long.prototype.toString.call(message.revision) : options.longs === $Number ? new $util.LongBits(message.revision.low >>> 0, message.revision.high >>> 0).toNumber() : message.revision;
                    if (message.tags && message.tags.length) {
                        object.tags = $Array(message.tags.length);
                        for (var j = 0; j < message.tags.length; ++j)
                            object.tags[j] = $root.codexweb.v1.TagInfo.toObject(message.tags[j], options, _depth + 1);
                    }
                    if (message.assignments && message.assignments.length) {
                        object.assignments = $Array(message.assignments.length);
                        for (var j = 0; j < message.assignments.length; ++j)
                            object.assignments[j] = $root.codexweb.v1.ThreadTagAssignment.toObject(message.assignments[j], options, _depth + 1);
                    }
                    if (message.affectedConversations != null && $Object.hasOwnProperty.call(message, "affectedConversations"))
                        object.affectedConversations = message.affectedConversations;
                    return object;
                };

                TagsResponse.prototype.toJSON = function() {
                    return TagsResponse.toObject(this, $protobuf.util.toJSONOptions);
                };

                TagsResponse.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.TagsResponse";
                };

                return TagsResponse;
            })();

            v1.TagCreateRequest = (function() {

                var TagCreateRequest = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                TagCreateRequest.prototype.name = "";
                TagCreateRequest.prototype.color = "";
                TagCreateRequest.prototype.storeId = "";
                TagCreateRequest.prototype.revision = $util.Long ? $util.Long.fromBits(0,0,false) : 0;

                TagCreateRequest.create = function(properties) {
                    return new TagCreateRequest(properties);
                };

                TagCreateRequest.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.name != null && $Object.hasOwnProperty.call(message, "name") && message.name !== "")
                        writer.uint32(10).string(message.name);
                    if (message.color != null && $Object.hasOwnProperty.call(message, "color") && message.color !== "")
                        writer.uint32(18).string(message.color);
                    if (message.storeId != null && $Object.hasOwnProperty.call(message, "storeId") && message.storeId !== "")
                        writer.uint32(26).string(message.storeId);
                    if (message.revision != null && $Object.hasOwnProperty.call(message, "revision") && (typeof message.revision === "object" ? message.revision.low || message.revision.high : message.revision !== 0))
                        writer.uint32(32).int64(message.revision);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                TagCreateRequest.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                TagCreateRequest.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.TagCreateRequest();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.name = value;
                                else
                                    delete message.name;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.color = value;
                                else
                                    delete message.color;
                                continue;
                            }
                        case 3: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.storeId = value;
                                else
                                    delete message.storeId;
                                continue;
                            }
                        case 4: {
                                if (wireType !== 0)
                                    break;
                                if (typeof (value = reader.int64()) === "object" ? value.low || value.high : value !== 0)
                                    message.revision = value;
                                else
                                    delete message.revision;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                TagCreateRequest.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                TagCreateRequest.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.name != null && $Object.hasOwnProperty.call(message, "name"))
                        if (!$util.isString(message.name))
                            return "name: string expected";
                    if (message.color != null && $Object.hasOwnProperty.call(message, "color"))
                        if (!$util.isString(message.color))
                            return "color: string expected";
                    if (message.storeId != null && $Object.hasOwnProperty.call(message, "storeId"))
                        if (!$util.isString(message.storeId))
                            return "storeId: string expected";
                    if (message.revision != null && $Object.hasOwnProperty.call(message, "revision"))
                        if (!$util.isInteger(message.revision) && !(message.revision && $util.isInteger(message.revision.low) && $util.isInteger(message.revision.high)))
                            return "revision: integer|Long expected";
                    return null;
                };

                TagCreateRequest.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.TagCreateRequest)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.TagCreateRequest: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.TagCreateRequest();
                    if (object.name != null)
                        if (typeof object.name !== "string" || object.name.length)
                            message.name = $String(object.name);
                    if (object.color != null)
                        if (typeof object.color !== "string" || object.color.length)
                            message.color = $String(object.color);
                    if (object.storeId != null)
                        if (typeof object.storeId !== "string" || object.storeId.length)
                            message.storeId = $String(object.storeId);
                    if (object.revision != null)
                        if (typeof object.revision === "object" ? object.revision.low || object.revision.high : $Number(object.revision) !== 0)
                            if ($util.Long)
                                message.revision = $util.Long.fromValue(object.revision, false);
                            else if (typeof object.revision === "string")
                                message.revision = $parseInt(object.revision, 10);
                            else if (typeof object.revision === "number")
                                message.revision = object.revision;
                            else if (typeof object.revision === "object")
                                message.revision = new $util.LongBits(object.revision.low >>> 0, object.revision.high >>> 0).toNumber();
                    return message;
                };

                TagCreateRequest.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults) {
                        object.name = "";
                        object.color = "";
                        object.storeId = "";
                        if ($util.Long) {
                            var long = new $util.Long(0, 0, false);
                            object.revision = options.longs === $String ? long.toString() : options.longs === $Number ? long.toNumber() : typeof $BigInt !== "undefined" && options.longs === $BigInt ? long.toBigInt() : long;
                        } else
                            object.revision = options.longs === $String ? "0" : typeof $BigInt !== "undefined" && options.longs === $BigInt ? $BigInt("0") : 0;
                    }
                    if (message.name != null && $Object.hasOwnProperty.call(message, "name"))
                        object.name = message.name;
                    if (message.color != null && $Object.hasOwnProperty.call(message, "color"))
                        object.color = message.color;
                    if (message.storeId != null && $Object.hasOwnProperty.call(message, "storeId"))
                        object.storeId = message.storeId;
                    if (message.revision != null && $Object.hasOwnProperty.call(message, "revision"))
                        if (typeof $BigInt !== "undefined" && options.longs === $BigInt)
                            object.revision = typeof message.revision === "number" ? $BigInt(message.revision) : $util.Long.fromBits(message.revision.low >>> 0, message.revision.high >>> 0, false).toBigInt();
                        else if (typeof message.revision === "number")
                            object.revision = options.longs === $String ? $String(message.revision) : message.revision;
                        else
                            object.revision = options.longs === $String ? $util.Long.prototype.toString.call(message.revision) : options.longs === $Number ? new $util.LongBits(message.revision.low >>> 0, message.revision.high >>> 0).toNumber() : message.revision;
                    return object;
                };

                TagCreateRequest.prototype.toJSON = function() {
                    return TagCreateRequest.toObject(this, $protobuf.util.toJSONOptions);
                };

                TagCreateRequest.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.TagCreateRequest";
                };

                return TagCreateRequest;
            })();

            v1.TagUpdateRequest = (function() {

                var TagUpdateRequest = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                TagUpdateRequest.prototype.id = "";
                TagUpdateRequest.prototype.name = "";
                TagUpdateRequest.prototype.color = "";
                TagUpdateRequest.prototype.storeId = "";
                TagUpdateRequest.prototype.revision = $util.Long ? $util.Long.fromBits(0,0,false) : 0;

                TagUpdateRequest.create = function(properties) {
                    return new TagUpdateRequest(properties);
                };

                TagUpdateRequest.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.id != null && $Object.hasOwnProperty.call(message, "id") && message.id !== "")
                        writer.uint32(10).string(message.id);
                    if (message.name != null && $Object.hasOwnProperty.call(message, "name") && message.name !== "")
                        writer.uint32(18).string(message.name);
                    if (message.color != null && $Object.hasOwnProperty.call(message, "color") && message.color !== "")
                        writer.uint32(26).string(message.color);
                    if (message.storeId != null && $Object.hasOwnProperty.call(message, "storeId") && message.storeId !== "")
                        writer.uint32(34).string(message.storeId);
                    if (message.revision != null && $Object.hasOwnProperty.call(message, "revision") && (typeof message.revision === "object" ? message.revision.low || message.revision.high : message.revision !== 0))
                        writer.uint32(40).int64(message.revision);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                TagUpdateRequest.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                TagUpdateRequest.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.TagUpdateRequest();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.id = value;
                                else
                                    delete message.id;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.name = value;
                                else
                                    delete message.name;
                                continue;
                            }
                        case 3: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.color = value;
                                else
                                    delete message.color;
                                continue;
                            }
                        case 4: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.storeId = value;
                                else
                                    delete message.storeId;
                                continue;
                            }
                        case 5: {
                                if (wireType !== 0)
                                    break;
                                if (typeof (value = reader.int64()) === "object" ? value.low || value.high : value !== 0)
                                    message.revision = value;
                                else
                                    delete message.revision;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                TagUpdateRequest.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                TagUpdateRequest.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.id != null && $Object.hasOwnProperty.call(message, "id"))
                        if (!$util.isString(message.id))
                            return "id: string expected";
                    if (message.name != null && $Object.hasOwnProperty.call(message, "name"))
                        if (!$util.isString(message.name))
                            return "name: string expected";
                    if (message.color != null && $Object.hasOwnProperty.call(message, "color"))
                        if (!$util.isString(message.color))
                            return "color: string expected";
                    if (message.storeId != null && $Object.hasOwnProperty.call(message, "storeId"))
                        if (!$util.isString(message.storeId))
                            return "storeId: string expected";
                    if (message.revision != null && $Object.hasOwnProperty.call(message, "revision"))
                        if (!$util.isInteger(message.revision) && !(message.revision && $util.isInteger(message.revision.low) && $util.isInteger(message.revision.high)))
                            return "revision: integer|Long expected";
                    return null;
                };

                TagUpdateRequest.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.TagUpdateRequest)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.TagUpdateRequest: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.TagUpdateRequest();
                    if (object.id != null)
                        if (typeof object.id !== "string" || object.id.length)
                            message.id = $String(object.id);
                    if (object.name != null)
                        if (typeof object.name !== "string" || object.name.length)
                            message.name = $String(object.name);
                    if (object.color != null)
                        if (typeof object.color !== "string" || object.color.length)
                            message.color = $String(object.color);
                    if (object.storeId != null)
                        if (typeof object.storeId !== "string" || object.storeId.length)
                            message.storeId = $String(object.storeId);
                    if (object.revision != null)
                        if (typeof object.revision === "object" ? object.revision.low || object.revision.high : $Number(object.revision) !== 0)
                            if ($util.Long)
                                message.revision = $util.Long.fromValue(object.revision, false);
                            else if (typeof object.revision === "string")
                                message.revision = $parseInt(object.revision, 10);
                            else if (typeof object.revision === "number")
                                message.revision = object.revision;
                            else if (typeof object.revision === "object")
                                message.revision = new $util.LongBits(object.revision.low >>> 0, object.revision.high >>> 0).toNumber();
                    return message;
                };

                TagUpdateRequest.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults) {
                        object.id = "";
                        object.name = "";
                        object.color = "";
                        object.storeId = "";
                        if ($util.Long) {
                            var long = new $util.Long(0, 0, false);
                            object.revision = options.longs === $String ? long.toString() : options.longs === $Number ? long.toNumber() : typeof $BigInt !== "undefined" && options.longs === $BigInt ? long.toBigInt() : long;
                        } else
                            object.revision = options.longs === $String ? "0" : typeof $BigInt !== "undefined" && options.longs === $BigInt ? $BigInt("0") : 0;
                    }
                    if (message.id != null && $Object.hasOwnProperty.call(message, "id"))
                        object.id = message.id;
                    if (message.name != null && $Object.hasOwnProperty.call(message, "name"))
                        object.name = message.name;
                    if (message.color != null && $Object.hasOwnProperty.call(message, "color"))
                        object.color = message.color;
                    if (message.storeId != null && $Object.hasOwnProperty.call(message, "storeId"))
                        object.storeId = message.storeId;
                    if (message.revision != null && $Object.hasOwnProperty.call(message, "revision"))
                        if (typeof $BigInt !== "undefined" && options.longs === $BigInt)
                            object.revision = typeof message.revision === "number" ? $BigInt(message.revision) : $util.Long.fromBits(message.revision.low >>> 0, message.revision.high >>> 0, false).toBigInt();
                        else if (typeof message.revision === "number")
                            object.revision = options.longs === $String ? $String(message.revision) : message.revision;
                        else
                            object.revision = options.longs === $String ? $util.Long.prototype.toString.call(message.revision) : options.longs === $Number ? new $util.LongBits(message.revision.low >>> 0, message.revision.high >>> 0).toNumber() : message.revision;
                    return object;
                };

                TagUpdateRequest.prototype.toJSON = function() {
                    return TagUpdateRequest.toObject(this, $protobuf.util.toJSONOptions);
                };

                TagUpdateRequest.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.TagUpdateRequest";
                };

                return TagUpdateRequest;
            })();

            v1.TagDeleteRequest = (function() {

                var TagDeleteRequest = function (properties) {
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                TagDeleteRequest.prototype.id = "";
                TagDeleteRequest.prototype.storeId = "";
                TagDeleteRequest.prototype.revision = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                TagDeleteRequest.prototype.expectedAssignments = 0;

                TagDeleteRequest.create = function(properties) {
                    return new TagDeleteRequest(properties);
                };

                TagDeleteRequest.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.id != null && $Object.hasOwnProperty.call(message, "id") && message.id !== "")
                        writer.uint32(10).string(message.id);
                    if (message.storeId != null && $Object.hasOwnProperty.call(message, "storeId") && message.storeId !== "")
                        writer.uint32(18).string(message.storeId);
                    if (message.revision != null && $Object.hasOwnProperty.call(message, "revision") && (typeof message.revision === "object" ? message.revision.low || message.revision.high : message.revision !== 0))
                        writer.uint32(24).int64(message.revision);
                    if (message.expectedAssignments != null && $Object.hasOwnProperty.call(message, "expectedAssignments") && message.expectedAssignments !== 0)
                        writer.uint32(32).uint32(message.expectedAssignments);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                TagDeleteRequest.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                TagDeleteRequest.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.TagDeleteRequest();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.id = value;
                                else
                                    delete message.id;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.storeId = value;
                                else
                                    delete message.storeId;
                                continue;
                            }
                        case 3: {
                                if (wireType !== 0)
                                    break;
                                if (typeof (value = reader.int64()) === "object" ? value.low || value.high : value !== 0)
                                    message.revision = value;
                                else
                                    delete message.revision;
                                continue;
                            }
                        case 4: {
                                if (wireType !== 0)
                                    break;
                                if (value = reader.uint32())
                                    message.expectedAssignments = value;
                                else
                                    delete message.expectedAssignments;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                TagDeleteRequest.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                TagDeleteRequest.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.id != null && $Object.hasOwnProperty.call(message, "id"))
                        if (!$util.isString(message.id))
                            return "id: string expected";
                    if (message.storeId != null && $Object.hasOwnProperty.call(message, "storeId"))
                        if (!$util.isString(message.storeId))
                            return "storeId: string expected";
                    if (message.revision != null && $Object.hasOwnProperty.call(message, "revision"))
                        if (!$util.isInteger(message.revision) && !(message.revision && $util.isInteger(message.revision.low) && $util.isInteger(message.revision.high)))
                            return "revision: integer|Long expected";
                    if (message.expectedAssignments != null && $Object.hasOwnProperty.call(message, "expectedAssignments"))
                        if (!$util.isInteger(message.expectedAssignments))
                            return "expectedAssignments: integer expected";
                    return null;
                };

                TagDeleteRequest.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.TagDeleteRequest)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.TagDeleteRequest: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.TagDeleteRequest();
                    if (object.id != null)
                        if (typeof object.id !== "string" || object.id.length)
                            message.id = $String(object.id);
                    if (object.storeId != null)
                        if (typeof object.storeId !== "string" || object.storeId.length)
                            message.storeId = $String(object.storeId);
                    if (object.revision != null)
                        if (typeof object.revision === "object" ? object.revision.low || object.revision.high : $Number(object.revision) !== 0)
                            if ($util.Long)
                                message.revision = $util.Long.fromValue(object.revision, false);
                            else if (typeof object.revision === "string")
                                message.revision = $parseInt(object.revision, 10);
                            else if (typeof object.revision === "number")
                                message.revision = object.revision;
                            else if (typeof object.revision === "object")
                                message.revision = new $util.LongBits(object.revision.low >>> 0, object.revision.high >>> 0).toNumber();
                    if (object.expectedAssignments != null)
                        if ($Number(object.expectedAssignments) !== 0)
                            message.expectedAssignments = object.expectedAssignments >>> 0;
                    return message;
                };

                TagDeleteRequest.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.defaults) {
                        object.id = "";
                        object.storeId = "";
                        if ($util.Long) {
                            var long = new $util.Long(0, 0, false);
                            object.revision = options.longs === $String ? long.toString() : options.longs === $Number ? long.toNumber() : typeof $BigInt !== "undefined" && options.longs === $BigInt ? long.toBigInt() : long;
                        } else
                            object.revision = options.longs === $String ? "0" : typeof $BigInt !== "undefined" && options.longs === $BigInt ? $BigInt("0") : 0;
                        object.expectedAssignments = 0;
                    }
                    if (message.id != null && $Object.hasOwnProperty.call(message, "id"))
                        object.id = message.id;
                    if (message.storeId != null && $Object.hasOwnProperty.call(message, "storeId"))
                        object.storeId = message.storeId;
                    if (message.revision != null && $Object.hasOwnProperty.call(message, "revision"))
                        if (typeof $BigInt !== "undefined" && options.longs === $BigInt)
                            object.revision = typeof message.revision === "number" ? $BigInt(message.revision) : $util.Long.fromBits(message.revision.low >>> 0, message.revision.high >>> 0, false).toBigInt();
                        else if (typeof message.revision === "number")
                            object.revision = options.longs === $String ? $String(message.revision) : message.revision;
                        else
                            object.revision = options.longs === $String ? $util.Long.prototype.toString.call(message.revision) : options.longs === $Number ? new $util.LongBits(message.revision.low >>> 0, message.revision.high >>> 0).toNumber() : message.revision;
                    if (message.expectedAssignments != null && $Object.hasOwnProperty.call(message, "expectedAssignments"))
                        object.expectedAssignments = message.expectedAssignments;
                    return object;
                };

                TagDeleteRequest.prototype.toJSON = function() {
                    return TagDeleteRequest.toObject(this, $protobuf.util.toJSONOptions);
                };

                TagDeleteRequest.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.TagDeleteRequest";
                };

                return TagDeleteRequest;
            })();

            v1.ThreadTagsRequest = (function() {

                var ThreadTagsRequest = function (properties) {
                    this.tagIds = [];
                    if (properties)
                        for (var keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                };

                ThreadTagsRequest.prototype.threadId = "";
                ThreadTagsRequest.prototype.tagIds = $util.emptyArray;
                ThreadTagsRequest.prototype.storeId = "";
                ThreadTagsRequest.prototype.revision = $util.Long ? $util.Long.fromBits(0,0,false) : 0;

                ThreadTagsRequest.create = function(properties) {
                    return new ThreadTagsRequest(properties);
                };

                ThreadTagsRequest.encode = function (message, writer, _depth) {
                    if (!writer)
                        writer = $Writer.create();
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId") && message.threadId !== "")
                        writer.uint32(10).string(message.threadId);
                    if (message.tagIds != null && message.tagIds.length)
                        for (var i = 0; i < message.tagIds.length; ++i)
                            writer.uint32(18).string(message.tagIds[i]);
                    if (message.storeId != null && $Object.hasOwnProperty.call(message, "storeId") && message.storeId !== "")
                        writer.uint32(26).string(message.storeId);
                    if (message.revision != null && $Object.hasOwnProperty.call(message, "revision") && (typeof message.revision === "object" ? message.revision.low || message.revision.high : message.revision !== 0))
                        writer.uint32(32).int64(message.revision);
                    if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                        for (var i = 0; i < message.$unknowns.length; ++i)
                            writer.raw(message.$unknowns[i]);
                    return writer;
                };

                ThreadTagsRequest.encodeDelimited = function(message, writer) {
                    return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
                };

                ThreadTagsRequest.decode = function (reader, length, _end, _depth, _target) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $Reader.recursionLimit)
                        throw $Error("max depth exceeded");
                    var end, message, value;
                    if (length === $undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw $RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = _target || new $root.codexweb.v1.ThreadTagsRequest();
                    while (reader.pos < end) {
                        var start = reader.pos;
                        var tag = reader.tag();
                        if (tag === _end) {
                            _end = $undefined;
                            break;
                        }
                        var wireType = tag & 7;
                        switch (tag >>>= 3) {
                        case 1: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.threadId = value;
                                else
                                    delete message.threadId;
                                continue;
                            }
                        case 2: {
                                if (wireType !== 2)
                                    break;
                                if (!(message.tagIds && message.tagIds.length))
                                    message.tagIds = [];
                                message.tagIds.push(reader.stringVerify());
                                continue;
                            }
                        case 3: {
                                if (wireType !== 2)
                                    break;
                                if ((value = reader.stringVerify()).length)
                                    message.storeId = value;
                                else
                                    delete message.storeId;
                                continue;
                            }
                        case 4: {
                                if (wireType !== 0)
                                    break;
                                if (typeof (value = reader.int64()) === "object" ? value.low || value.high : value !== 0)
                                    message.revision = value;
                                else
                                    delete message.revision;
                                continue;
                            }
                        }
                        reader.skipType(wireType, _depth, tag);
                        if (!reader.discardUnknown) {
                            $util.makeProp(message, "$unknowns", false);
                            (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                        }
                    }
                    if (length !== $undefined) {
                        if (reader.pos !== end)
                            throw $RangeError("index out of range");
                        reader.len = length;
                    }
                    if (_end !== $undefined)
                        throw $Error("missing end group");
                    return message;
                };

                ThreadTagsRequest.decodeDelimited = function(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.size());
                };

                ThreadTagsRequest.verify = function (message, _depth) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        return "max depth exceeded";
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId"))
                        if (!$util.isString(message.threadId))
                            return "threadId: string expected";
                    if (message.tagIds != null && $Object.hasOwnProperty.call(message, "tagIds")) {
                        if (!$Array.isArray(message.tagIds))
                            return "tagIds: array expected";
                        for (var i = 0; i < message.tagIds.length; ++i)
                            if (!$util.isString(message.tagIds[i]))
                                return "tagIds: string[] expected";
                    }
                    if (message.storeId != null && $Object.hasOwnProperty.call(message, "storeId"))
                        if (!$util.isString(message.storeId))
                            return "storeId: string expected";
                    if (message.revision != null && $Object.hasOwnProperty.call(message, "revision"))
                        if (!$util.isInteger(message.revision) && !(message.revision && $util.isInteger(message.revision.low) && $util.isInteger(message.revision.high)))
                            return "revision: integer|Long expected";
                    return null;
                };

                ThreadTagsRequest.fromObject = function (object, _depth) {
                    if (object instanceof $root.codexweb.v1.ThreadTagsRequest)
                        return object;
                    if (!$util.isObject(object))
                        throw $TypeError(".codexweb.v1.ThreadTagsRequest: object expected");
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var message = new $root.codexweb.v1.ThreadTagsRequest();
                    if (object.threadId != null)
                        if (typeof object.threadId !== "string" || object.threadId.length)
                            message.threadId = $String(object.threadId);
                    if (object.tagIds) {
                        if (!$Array.isArray(object.tagIds))
                            throw $TypeError(".codexweb.v1.ThreadTagsRequest.tagIds: array expected");
                        message.tagIds = $Array(object.tagIds.length);
                        for (var i = 0; i < object.tagIds.length; ++i)
                            message.tagIds[i] = $String(object.tagIds[i]);
                    }
                    if (object.storeId != null)
                        if (typeof object.storeId !== "string" || object.storeId.length)
                            message.storeId = $String(object.storeId);
                    if (object.revision != null)
                        if (typeof object.revision === "object" ? object.revision.low || object.revision.high : $Number(object.revision) !== 0)
                            if ($util.Long)
                                message.revision = $util.Long.fromValue(object.revision, false);
                            else if (typeof object.revision === "string")
                                message.revision = $parseInt(object.revision, 10);
                            else if (typeof object.revision === "number")
                                message.revision = object.revision;
                            else if (typeof object.revision === "object")
                                message.revision = new $util.LongBits(object.revision.low >>> 0, object.revision.high >>> 0).toNumber();
                    return message;
                };

                ThreadTagsRequest.toObject = function (message, options, _depth) {
                    if (!options)
                        options = {};
                    if (_depth === $undefined)
                        _depth = 0;
                    if (_depth > $util.recursionLimit)
                        throw $Error("max depth exceeded");
                    var object = {};
                    if (options.arrays || options.defaults)
                        object.tagIds = [];
                    if (options.defaults) {
                        object.threadId = "";
                        object.storeId = "";
                        if ($util.Long) {
                            var long = new $util.Long(0, 0, false);
                            object.revision = options.longs === $String ? long.toString() : options.longs === $Number ? long.toNumber() : typeof $BigInt !== "undefined" && options.longs === $BigInt ? long.toBigInt() : long;
                        } else
                            object.revision = options.longs === $String ? "0" : typeof $BigInt !== "undefined" && options.longs === $BigInt ? $BigInt("0") : 0;
                    }
                    if (message.threadId != null && $Object.hasOwnProperty.call(message, "threadId"))
                        object.threadId = message.threadId;
                    if (message.tagIds && message.tagIds.length) {
                        object.tagIds = $Array(message.tagIds.length);
                        for (var j = 0; j < message.tagIds.length; ++j)
                            object.tagIds[j] = message.tagIds[j];
                    }
                    if (message.storeId != null && $Object.hasOwnProperty.call(message, "storeId"))
                        object.storeId = message.storeId;
                    if (message.revision != null && $Object.hasOwnProperty.call(message, "revision"))
                        if (typeof $BigInt !== "undefined" && options.longs === $BigInt)
                            object.revision = typeof message.revision === "number" ? $BigInt(message.revision) : $util.Long.fromBits(message.revision.low >>> 0, message.revision.high >>> 0, false).toBigInt();
                        else if (typeof message.revision === "number")
                            object.revision = options.longs === $String ? $String(message.revision) : message.revision;
                        else
                            object.revision = options.longs === $String ? $util.Long.prototype.toString.call(message.revision) : options.longs === $Number ? new $util.LongBits(message.revision.low >>> 0, message.revision.high >>> 0).toNumber() : message.revision;
                    return object;
                };

                ThreadTagsRequest.prototype.toJSON = function() {
                    return ThreadTagsRequest.toObject(this, $protobuf.util.toJSONOptions);
                };

                ThreadTagsRequest.getTypeUrl = function(prefix) {
                    if (prefix === $undefined)
                        prefix = "type.googleapis.com";
                    return prefix + "/codexweb.v1.ThreadTagsRequest";
                };

                return ThreadTagsRequest;
            })();

            return v1;
        })();

        return codexweb;
    })();

    return $root;
})(protobuf);
