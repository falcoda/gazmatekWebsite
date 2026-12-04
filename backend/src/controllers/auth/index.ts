import AuthService from "@src/services/auth/authService";
import TokenService from "@src/services/auth/tokenService";
import UserRefreshTokenStore from "@src/services/auth/userRefreshTokenStore";
import type { Pool } from "pg";

import AuthCRUD from "./authCRUD";

class AuthController {
  register: AuthCRUD["register"];
  login: AuthCRUD["login"];
  refresh: AuthCRUD["refresh"];
  logout: AuthCRUD["logout"];
  me: AuthCRUD["me"];
  forgotPassword: AuthCRUD["forgotPassword"];
  resetPassword: AuthCRUD["resetPassword"];

  constructor(db: Pool) {
    const tokenService = new TokenService(new UserRefreshTokenStore(db));
    const authService = new AuthService(db, tokenService);
    const authCRUD = new AuthCRUD(authService);

    this.register = authCRUD.register.bind(authCRUD);
    this.login = authCRUD.login.bind(authCRUD);
    this.refresh = authCRUD.refresh.bind(authCRUD);
    this.logout = authCRUD.logout.bind(authCRUD);
    this.me = authCRUD.me.bind(authCRUD);
    this.forgotPassword = authCRUD.forgotPassword.bind(authCRUD);
    this.resetPassword = authCRUD.resetPassword.bind(authCRUD);
  }
}

export default AuthController;
