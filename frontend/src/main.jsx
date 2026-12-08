import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

function App() {
  const [session, S] = useState(null),
    [page, P] = useState("Товары"),
    [error, E] = useState(""),
    [products, B] = useState([]),
    [orders, O] = useState([]),
    [moves, M] = useState([]),
    [users, U] = useState([]),
    [cart, C] = useState({}),
    [edit, D] = useState(null),
    [search, Q] = useState(""),
    [details, H] = useState(null);
  async function api(query, variables = {}) {
    const r = await fetch("/graphql", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(session ? { Authorization: "Bearer " + session.token } : {}),
      },
      body: JSON.stringify({ query, variables }),
    });

    if (!r.ok) {
      if (r.status === 401) S(null);
      throw Error("Ошибка обращения к серверу");
    }

    const x = await r.json();

    if (x.errors?.length) {
      const error = x.errors[0];

      if (error.extensions?.code === "UNAUTHENTICATED") {
        S(null);
      }

      throw Error(
        error.extensions?.code === "INTERNAL_SERVER_ERROR"
          ? "Внутренняя ошибка сервера"
          : error.message,
      );
    }

    return x.data;
  }
  async function load() {
    const data = await api(`
      query {
        products {
          id
          sku
          name
          category
          price
          stock
          minimum
        }
        orders {
          id
          customer
          status
          total
          created_at
        }
        movements {
          id
          product_id
          product_name
          order_id
          change
          reason
          created_at
        }
      }
    `);

    B(data.products);
    O(data.orders);
    M(data.movements);

    if (session.role === "ADMIN") {
      const employees = await api(`
        query {
          users {
            id
            username
            role
            active
          }
        }
      `);

      U(employees.users);
    }
  }
  async function run(fn) {
    E("");
    try {
      await fn();
    } catch (e) {
      E(e.message);
    }
  }
  useEffect(() => {
    if (session) run(load);
  }, [session]);
  function form(fn) {
    return (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      run(() => fn(f, e.target));
    };
  }
  if (!session)
    return (
      <main className="login">
        <h1>Склад и заказы</h1>
        <form
          onSubmit={form(async (f) => {
            const data = await api(
              `
              mutation Login($username: String!, $password: String!) {
                login(username: $username, password: $password) {
                  token
                  role
                  username
                }
              }
            `,
              f,
            );

            S(data.login);
            P("Товары");
          })}
        >
          <input name="username" placeholder="Логин" required />
          <input
            name="password"
            type="password"
            placeholder="Пароль"
            required
          />
          <button>Войти</button>
        </form>
        {error && <p className="error">{error}</p>}
      </main>
    );
  const mutate = (query, variables) =>
    run(async () => {
      await api(query, variables);
      await load();
    });
  return (
    <>
      <header>
        <strong>Склад и заказы</strong>
        <span>{session.role}</span>
        <button
          onClick={() => {
            S(null);
            C({});
            D(null);
            H(null);
            E("");
          }}
        >
          Выйти
        </button>
      </header>
      <nav>
        {[
          "Главная",
          "Товары",
          "Заказы",
          "Движение товаров",
          ...(session.role === "ADMIN" ? ["Сотрудники"] : []),
        ].map((p) => (
          <button
            key={p}
            className={p === page ? "active" : ""}
            onClick={() => {
              P(p);
              H(null);
            }}
          >
            {p}
          </button>
        ))}
      </nav>
      <main>
        <h1>{page}</h1>
        {error && <p className="error">{error}</p>}
        {page === "Главная" && (
          <section className="stats">
            {[
              ["Товаров", products.length],
              [
                "Низкий остаток",
                products.filter((p) => p.stock <= p.minimum).length,
              ],
              ["Заказов", orders.length],
              [
                "Завершено",
                orders.filter((o) => o.status === "COMPLETED").length,
              ],
            ].map(([k, v]) => (
              <article key={k}>
                {k}
                <h2>{v}</h2>
              </article>
            ))}
          </section>
        )}

        {page === "Товары" && (
          <>
            <section className="product-panel">
              <h2>{edit ? "Редактирование товара" : "Добавление товара"}</h2>

              <form
                className="product-form"
                key={edit?.id || "new"}
                onSubmit={form(async (f, el) => {
                  const data = {
                    ...f,
                    price: Number(f.price),
                    minimum: Number(f.minimum),
                  };

                  if (edit) {
                    await api(
                      `
                mutation UpdateProduct($id: ID!, $data: ProductInput!) {
                  updateProduct(id: $id, data: $data) {
                    id
                  }
                }
              `,
                      { id: edit.id, data },
                    );
                  } else {
                    await api(
                      `
                mutation CreateProduct($data: ProductInput!) {
                  createProduct(data: $data) {
                    id
                  }
                }
              `,
                      { data },
                    );
                  }

                  D(null);
                  el.reset();
                  await load();
                })}
              >
                <label>
                  Артикул
                  <input
                    name="sku"
                    placeholder="Например, KB-001"
                    defaultValue={edit?.sku}
                    required
                  />
                </label>

                <label>
                  Название
                  <input
                    name="name"
                    placeholder="Название товара"
                    defaultValue={edit?.name}
                    required
                  />
                </label>

                <label>
                  Категория
                  <input
                    name="category"
                    placeholder="Например, Электроника"
                    defaultValue={edit?.category}
                    required
                  />
                </label>

                <label>
                  Цена, ₽
                  <input
                    name="price"
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="0.00"
                    defaultValue={edit?.price}
                    required
                  />
                </label>

                <label>
                  Минимальный остаток, шт.
                  <input
                    name="minimum"
                    type="number"
                    min="0"
                    max="1000000"
                    step="1"
                    defaultValue={edit?.minimum ?? 5}
                    required
                  />
                </label>

                <div className="form-actions">
                  <button>
                    {edit ? "Сохранить изменения" : "Добавить товар"}
                  </button>

                  {edit && (
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => D(null)}
                    >
                      Отмена
                    </button>
                  )}
                </div>
              </form>
            </section>

            <div className="search-panel">
              <label>
                Поиск товаров
                <input
                  className="product-search"
                  placeholder="Поиск по названию или артикулу"
                  value={search}
                  onChange={(e) => Q(e.target.value)}
                />
              </label>
            </div>

            <div className="table-wrapper">
              <table className="product-table">
                <thead>
                  <tr>
                    <th>Артикул</th>
                    <th>Название</th>
                    <th>Категория</th>
                    <th>Цена, ₽</th>
                    <th>Остаток, шт.</th>
                    <th>Мин. остаток, шт.</th>
                    <th>Действия</th>
                  </tr>
                </thead>

                <tbody>
                  {products
                    .filter((p) =>
                      (p.name + " " + p.sku)
                        .toLowerCase()
                        .includes(search.toLowerCase()),
                    )
                    .map((p) => (
                      <tr key={p.id}>
                        <td>{p.sku}</td>
                        <td>{p.name}</td>
                        <td>{p.category}</td>

                        <td>
                          {Number(p.price).toLocaleString("ru-RU", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>

                        <td>
                          <span
                            className={
                              p.stock <= p.minimum
                                ? "stock-badge stock-low"
                                : "stock-badge stock-normal"
                            }
                          >
                            {p.stock}
                          </span>
                        </td>

                        <td>{p.minimum}</td>

                        <td>
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => {
                              D(p);
                              window.scrollTo({
                                top: 0,
                                behavior: "smooth",
                              });
                            }}
                          >
                            Редактировать
                          </button>

                          <form
                            className="stock-form"
                            onSubmit={(e) => {
                              e.preventDefault();

                              const el = e.currentTarget;
                              const quantity = Number(
                                new FormData(el).get("quantity"),
                              );

                              const operation = e.nativeEvent.submitter?.value;

                              if (!operation) return;

                              const change =
                                operation === "outbound" ? -quantity : quantity;

                              run(async () => {
                                await api(
                                  `
                                    mutation UpdateStock($id: ID!, $change: Int!) {
                                      updateStock(id: $id, change: $change) {
                                        id
                                        stock
                                      }
                                    }
                                  `,
                                  {
                                    id: p.id,
                                    change,
                                  },
                                );

                                el.reset();
                                await load();
                              });
                            }}
                          >
                            <label>
                              Количество, шт.
                              <input
                                name="quantity"
                                type="number"
                                min="1"
                                max="1000000"
                                step="1"
                                placeholder="0"
                                required
                              />
                            </label>

                            <div className="stock-actions">
                              <button
                                type="submit"
                                value="inbound"
                                className="inbound-button"
                              >
                                + Поступление
                              </button>

                              <button
                                type="submit"
                                value="outbound"
                                className="outbound-button"
                              >
                                − Списание
                              </button>
                            </div>
                          </form>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            {products.filter((p) =>
              (p.name + " " + p.sku)
                .toLowerCase()
                .includes(search.toLowerCase()),
            ).length === 0 && (
              <p className="empty-message">Товары не найдены.</p>
            )}
          </>
        )}

        {page === "Заказы" && (
          <>
            <h2>Новый заказ</h2>

            <form
              onSubmit={form(async (f, el) => {
                await api(
                  `
                  mutation CreateOrder($data: OrderInput!) {
                    createOrder(data: $data) {
                      id
                      status
                      total
                    }
                  }
                `,
                  {
                    data: {
                      customer: f.customer,
                      items: Object.entries(cart)
                        .filter(([, q]) => Number(q) > 0)
                        .map(([id, q]) => ({
                          product_id: id,
                          quantity: Number(q),
                        })),
                    },
                  },
                );

                C({});
                el.reset();
                await load();
              })}
            >
              <input
                name="customer"
                placeholder="Покупатель / контакт"
                required
              />

              <div className="items">
                {products.map((p) => (
                  <label key={p.id}>
                    {p.name} – {p.price} ₽ (остаток {p.stock})
                    <input
                      type="number"
                      min="0"
                      max={p.stock}
                      step="1"
                      placeholder="0"
                      value={cart[p.id] ?? ""}
                      onChange={(e) => {
                        const value = e.target.value;

                        C((prev) => ({
                          ...prev,
                          [p.id]: value === "" ? "" : Number(value),
                        }));
                      }}
                    />
                  </label>
                ))}
              </div>

              <button>Создать заказ</button>
            </form>

            <table>
              <thead>
                <tr>
                  <th>№</th>
                  <th>Покупатель</th>
                  <th>Сумма, ₽</th>
                  <th>Статус</th>
                  <th>Действия</th>
                </tr>
              </thead>

              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td>{o.id.slice(-8).toUpperCase()}</td>
                    <td>{o.customer}</td>
                    <td>{o.total}</td>

                    <td>
                      {
                        {
                          NEW: "Новый",
                          COMPLETED: "Завершен",
                          CANCELLED: "Отменен",
                        }[o.status]
                      }
                    </td>

                    <td>
                      <button
                        onClick={() =>
                          run(async () => {
                            const data = await api(
                              `
            query GetOrder($id: ID!) {
              order(id: $id) {
                id
                customer
                status
                total
                items {
                  product_id
                  product_name
                  quantity
                  price
                }
              }
            }
          `,
                              { id: o.id },
                            );

                            H(data.order);
                          })
                        }
                      >
                        Состав
                      </button>

                      {o.status === "NEW" && (
                        <>
                          <button
                            onClick={() =>
                              mutate(
                                `
  mutation UpdateOrder($id: ID!, $status: OrderStatus!) {
    updateOrder(id: $id, status: $status) {
      id
      status
    }
  }
`,
                                {
                                  id: o.id,
                                  status: "COMPLETED",
                                },
                              )
                            }
                          >
                            Завершить
                          </button>

                          <button
                            onClick={() =>
                              mutate(
                                `
  mutation UpdateOrder($id: ID!, $status: OrderStatus!) {
    updateOrder(id: $id, status: $status) {
      id
      status
    }
  }
`,
                                {
                                  id: o.id,
                                  status: "CANCELLED",
                                },
                              )
                            }
                          >
                            Отменить
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {details && (
              <article>
                <h2>Состав заказа №{details.id.slice(-8).toUpperCase()}</h2>

                {details.items.map((i) => (
                  <p key={i.product_id}>
                    {i.product_name} – {i.quantity} шт. × {i.price} ₽
                  </p>
                ))}
              </article>
            )}
          </>
        )}

        {page === "Движение товаров" && (
          <table>
            <thead>
              <tr>
                <th>Товар</th>
                <th>Изменение</th>
                <th>Причина</th>
                <th>Дата</th>
              </tr>
            </thead>
            <tbody>
              {moves.map((m) => (
                <tr key={m.id}>
                  <td>{m.product_name}</td>
                  <td>{m.change}</td>
                  <td>{m.reason}</td>
                  <td>{new Date(m.created_at).toLocaleString("ru-RU")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {page === "Сотрудники" && (
          <>
            <form
              onSubmit={form(async (f, el) => {
                await api(
                  `
  mutation CreateUser($username: String!, $password: String!) {
    createUser(username: $username, password: $password) {
      id
      username
    }
  }
`,
                  f,
                );
                el.reset();
                await load();
              })}
            >
              <input name="username" placeholder="Логин" required />
              <input
                name="password"
                type="password"
                minLength="15"
                placeholder="Пароль (от 15 символов)"
                required
              />
              <button>Создать менеджера</button>
            </form>
            <table>
              <thead>
                <tr>
                  <th>Логин</th>
                  <th>Роль</th>
                  <th>Активен</th>
                  <th>Действие</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.username}</td>
                    <td>{u.role}</td>
                    <td>{u.active ? "Да" : "Нет"}</td>
                    <td>
                      {u.role === "MANAGER" && (
                        <button
                          onClick={() =>
                            mutate(
                              `
  mutation ToggleUser($id: ID!) {
    toggleUser(id: $id) {
      id
      active
    }
  }
`,
                              {
                                id: u.id,
                              },
                            )
                          }
                        >
                          {u.active ? "Блокировать" : "Разблокировать"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
