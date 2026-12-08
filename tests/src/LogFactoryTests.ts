import { LogFactory, LogFormat, LogLevel } from "../../dist/ts-lambda-api"

class LogFactoryTestClass {}

describe("LogFactoryTests", () => {
    test("when_logfactory_called_to_build_logger_then_no_exceptions_occur", () => {
        LogFactory.getDefaultLogger(LogFactoryTestClass)
    })

    test("when_logfactory_called_to_build_default_logger_then_no_exceptions_occur", () => {
        LogFactory.getDefaultLogger(LogFactoryTestClass)
    })

    test("when_logfactory_called_to_build_custom_logger_then_no_exceptions_occur", () => {
        LogFactory.getCustomLogger(LogFactoryTestClass, LogLevel.trace)
    })

    describe.each([
        [LogLevel.trace, ["traceEnabled", "debugEnabled", "infoEnabled", "warnEnabled", "errorEnabled", "fatalEnabled"]],
        [LogLevel.debug, ["debugEnabled", "infoEnabled", "warnEnabled", "errorEnabled", "fatalEnabled"]],
        [LogLevel.info,  ["infoEnabled", "warnEnabled", "errorEnabled", "fatalEnabled"]],
        [LogLevel.warn,  ["warnEnabled", "errorEnabled", "fatalEnabled"]],
        [LogLevel.error, ["errorEnabled", "fatalEnabled"]],
        [LogLevel.fatal, ["fatalEnabled"]],
        [LogLevel.off,   ["isOff"]]
    ])(
        "when_level_set_then_all_levels_above_the_current_level_report_enabled(LogLevel.%s)",
        (level, methods) => {
            test.each(methods.map(m => [m]))("reports enabled for %s", (methodName) => {
                const logger = LogFactory.getCustomLogger(LogFactoryTestClass, level)
                expect(logger[methodName]()).toBe(true)
            })
        }
    )

    describe.each([
        [LogLevel.debug, ["traceEnabled"]],
        [LogLevel.info,  ["traceEnabled", "debugEnabled"]],
        [LogLevel.warn,  ["traceEnabled", "debugEnabled", "infoEnabled"]],
        [LogLevel.error, ["traceEnabled", "debugEnabled", "infoEnabled", "warnEnabled"]],
        [LogLevel.fatal, ["traceEnabled", "debugEnabled", "infoEnabled", "warnEnabled", "errorEnabled"]],
        [LogLevel.off,   ["traceEnabled", "debugEnabled", "infoEnabled", "warnEnabled", "errorEnabled", "fatalEnabled"]]
    ])(
        "when_level_set_then_all_levels_below_the_current_level_report_disabled(LogLevel.%s)",
        (level, methods) => {
            test.each(methods.map(m => [m]))("reports disabled for %s", (methodName) => {
                const logger = LogFactory.getCustomLogger(LogFactoryTestClass, level)
                expect(logger[methodName]()).toBe(false)
            })
        }
    )

    describe.each([
        ["trace", "string"],
        ["trace", "json"],
        ["debug", "string"],
        ["debug", "json"],
        ["info", "string"],
        ["info", "json"],
        ["warn", "string"],
        ["warn", "json"],
        ["error", "string"],
        ["error", "json"],
        ["fatal", "string"],
        ["fatal", "json"]
    ])(
        "when_logger_called_for_level_then_no_exceptions_occur(%s, %s)",
        (levelMethod, format) => {
            test("no exception", () => {
                const logger = LogFactory.getCustomLogger(LogFactoryTestClass, LogLevel.trace, format as LogFormat)
                logger[levelMethod]("I am %s: %j", levelMethod, { some: "value" })
            })
        }
    )

    describe.each([
        ["string"],
        ["json"]
    ])(
        "when_logger_called_with_timestamp_enabled_then_no_exceptions_occur(%s)",
        (format) => {
            test("no exception", () => {
                const logger = LogFactory.getCustomLogger(LogFactoryTestClass, LogLevel.trace, format as LogFormat, true)
                logger.info("%s: %j", "Timestamp enabled test", { so: "I am" })
            })
        }
    )

    test("when_logger_called_with_circular_array_then_no_exceptions_occur", () => {
        const logger = LogFactory.getCustomLogger(LogFactoryTestClass, LogLevel.trace)
        const circularArray: unknown[] = []
        circularArray[0] = circularArray
        logger.info("not going to work: %j", circularArray)
    })

    test("when_logger_called_with_circular_object_then_no_exceptions_occur", () => {
        const logger = LogFactory.getCustomLogger(LogFactoryTestClass, LogLevel.trace)
        class CircularBoy {
            circular = this
        }
        const oneCircularBoy = new CircularBoy()
        logger.info("not going to work: %j", oneCircularBoy)
    })
})
