import path from "path"

import { AppConfig, ApiLambdaApp, ApiRequest, ApiResponse, LogLevel } from "../../dist/ts-lambda-api"

export class TestBase {
    static readonly CONTROLLERS_PATH: string[] = [path.join(__dirname, "..", "js", "test-controllers")]

    public appConfig: AppConfig
    public app: ApiLambdaApp

    public setup(appConfig?: AppConfig) {
        this.appConfig = appConfig || new AppConfig()
        this.appConfig.serverLogger = {
            level: LogLevel.trace
        }

        this.appConfig.logger = {
            level: "trace"
        }

        this.app = new ApiLambdaApp(TestBase.CONTROLLERS_PATH, this.appConfig)
    }

    public async sendRequest(request: ApiRequest): Promise<ApiResponse> {
        return await this.app.run(request, {})
    }
}
